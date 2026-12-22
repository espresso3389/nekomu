import {
  generateRegistrationOptions, verifyRegistrationResponse,
  generateAuthenticationOptions, verifyAuthenticationResponse,
} from '@simplewebauthn/server';
import { isoBase64URL } from '@simplewebauthn/server/helpers';
import { validate } from '../online/snapshot.js';
import { countDesktops, manageDesktops } from './desktops.js';
import { markOpened } from './retention.js';
import { visits } from './visits.js';

import { primary as origin, rpID } from './site.js';
const userID = owner => new TextEncoder().encode(owner);
const algorithms = [-7, -257];
const access = `EXISTS (SELECT 1 FROM devices d WHERE d.token_hash=? AND d.revoked IS NULL
  AND (d.owner=owners.id OR EXISTS (SELECT 1 FROM device_homes WHERE device=d.token_hash AND home=owners.id)))`;

export async function readHome(db, key, owner, now) {
  const home = await db.prepare(`SELECT id AS owner,revision,snapshot,
    (SELECT CASE WHEN writer=? THEN 'playing' ELSE 'watching' END FROM passkeys WHERE owner=owners.id) AS role
    FROM owners WHERE id=? AND ` + access).bind(key, owner, key).first();
  if (home) await markOpened(db,owner,now);
  return home;
}

// A second browser can view the same home. A conditional write checks the
// active device again inside the SQL statement, including in-flight saves.
export const canWrite = access + ' AND NOT EXISTS (SELECT 1 FROM passkeys WHERE owner=owners.id AND writer IS NOT ?)';

function summary(row) {
  const h = JSON.parse(row.snapshot)?.household;
  const names = h?.order.slice(0,3).map(id => h.cats.find(p => p.id === id)?.name).filter(Boolean) ?? [];
  return {owner:row.id, revision:row.revision, registered:!!row.registered, public:!!row.public, names, count:h?.order.length ?? 0};
}

async function begin({db, key, owner, now, reply, home}, purpose) {
  let options;
  if (purpose === 'enroll') {
    if (!home.snapshot || await db.prepare('SELECT 1 FROM passkeys WHERE owner=?').bind(owner).first())
      return reply(409, {error:'not_available'});
    const name = summary({...home,id:owner}).names[0] || 'nekomu';
    const label = name + ' · ' + owner.slice(0,6);
    options = await generateRegistrationOptions({
      rpID, rpName:'nekomu', userID:userID(owner), userName:label, userDisplayName:label,
      supportedAlgorithmIDs:algorithms, attestationType:'none', timeout:90000,
      authenticatorSelection:{residentKey:'required',requireResidentKey:true,userVerification:'required'},
    });
  } else {
    options = await generateAuthenticationOptions({rpID,userVerification:'required',timeout:90000});
  }
  await db.prepare(`INSERT INTO ceremonies (device,purpose,home,challenge,expires) VALUES (?,?,?,?,?)
    ON CONFLICT(device,purpose) DO UPDATE SET home=excluded.home,challenge=excluded.challenge,expires=excluded.expires`)
    .bind(key,purpose,owner,options.challenge,now+120).run();
  return reply(200,options);
}

async function verify({db, key, owner, now, reply, body}, purpose) {
  const rejected = () => reply(403,{error:'verification'});
  // A challenge belongs to this cookie, active home and type of operation.
  // Consume even an unsuccessful response, before doing any verification.
  const pending = await db.prepare(`DELETE FROM ceremonies WHERE device=? AND purpose=? AND home=?
    AND expires>? RETURNING challenge`).bind(key,purpose,owner,now).first();
  if (!pending || typeof body.id !== 'string' || body.id.length > 1400) return rejected();
  const checks = {
    response:body, expectedOrigin:origin, expectedRPID:rpID,
    expectedChallenge:pending.challenge, requireUserVerification:true,
  };
  if (purpose === 'enroll') {
    let result;
    try {
      result = await verifyRegistrationResponse({...checks,supportedAlgorithmIDs:algorithms});
    } catch { return rejected(); }
    if (!result.verified || body.clientExtensionResults?.credProps?.rk === false) return rejected();
    const {id,publicKey,counter} = result.registrationInfo.credential;
    const inserted = await db.prepare(`INSERT OR IGNORE INTO passkeys (credential,owner,public_key,counter,writer)
      SELECT ?,id,?,?,? FROM owners WHERE id=? AND snapshot IS NOT NULL AND ` + access)
      .bind(id,isoBase64URL.fromBuffer(publicKey),counter,key,owner,key).run();
    return inserted.meta.changes ? reply(200,{owner}) : reply(409,{error:'already_registered'});
  }
  const saved = await db.prepare('SELECT * FROM passkeys WHERE credential=?').bind(body.id).first();
  if (!saved || body.response?.userHandle !== isoBase64URL.fromBuffer(userID(saved.owner))) return rejected();
  let result;
  try {
    result = await verifyAuthenticationResponse({...checks,credential:{
      id:saved.credential,publicKey:isoBase64URL.toBuffer(saved.public_key),counter:saved.counter,
    }});
  } catch { return rejected(); }
  if (!result.verified) return rejected();
  const updated = await db.prepare('UPDATE passkeys SET counter=? WHERE credential=? AND counter=?')
    .bind(result.authenticationInfo.newCounter,saved.credential,saved.counter).run();
  if (!updated.meta.changes) return rejected();
  await db.prepare('INSERT OR IGNORE INTO device_homes(device,home) VALUES (?,?)').bind(key,saved.owner).run();
  return reply(200,{owner:saved.owner});
}

// Everything goes in one transaction. The first statement checks once more
// that this browser may save the home, and the rest depend on its mark.
async function deleteHome({db,key,owner,now,reply,body}) {
  const marked = 'EXISTS (SELECT 1 FROM deleted_homes WHERE id=?)';
  const {results} = await db.prepare('SELECT token_hash FROM devices WHERE owner=?').bind(owner).all();
  const [mark] = await db.batch([
    db.prepare(`INSERT OR IGNORE INTO deleted_homes(id,at) SELECT id,? FROM owners
      WHERE id=? AND revision=? AND ${canWrite} RETURNING id`).bind(now,owner,body.revision ?? -1,key,key),
    // A browser keeps its cookie and moves to another home it has opened, or
    // to a new one with nothing in it.
    ...results.flatMap(({token_hash}) => {
      const id = crypto.randomUUID();
      const other = 'SELECT home FROM device_homes WHERE device=? AND home<>?';
      return [
        db.prepare(`INSERT INTO owners(id,created,opened) SELECT ?,?,? WHERE ${marked} AND NOT EXISTS (${other})`)
          .bind(id,now,now,owner,token_hash,owner),
        db.prepare(`UPDATE devices SET owner=COALESCE((${other} LIMIT 1),?) WHERE token_hash=? AND ${marked}`)
          .bind(token_hash,owner,id,token_hash,owner),
      ];
    }),
    db.prepare(`DELETE FROM previous_saves WHERE owner=? AND ${marked}`).bind(owner,owner),
    // Passkeys, visits, souvenirs, play times and desktops go with the owner.
    db.prepare(`DELETE FROM owners WHERE id=? AND ${marked}`).bind(owner,owner),
    db.prepare('DELETE FROM deleted_homes WHERE at<?').bind(now-400*86400),
  ]);
  return mark.results.length ? reply(200,{}) : reply(409,{error:'changed'});
}

export async function manageHome(ctx, path) {
  const {db, key, owner, now, reply, body} = ctx;
  const home = await readHome(db,key,owner,now);
  if (!home) return reply(403,{error:'home'});
  if (path.startsWith('visits')) return visits(ctx,path,home);
  if (path.startsWith('desktop')) return manageDesktops(ctx,path,home);
  if (path === 'homes/delete') return deleteHome(ctx);
  if (path === 'homes/resume') {
    if (home.revision !== body.revision || !home.role) return reply(409,{error:'changed'});
    const changed = await db.prepare(`UPDATE passkeys SET writer=? WHERE owner=? AND EXISTS
      (SELECT 1 FROM owners WHERE id=? AND revision=? AND ` + access + ')')
      .bind(key,owner,owner,body.revision,key).run();
    return changed.meta.changes ? reply(200,{owner}) : reply(409,{error:'changed'});
  }
  if (path === 'homes/public') {
    if (typeof body.public !== 'boolean') return reply(400,{error:'public'});
    if (home.role === 'watching') return reply(409,{error:'watching'});
    const changed = await db.prepare('UPDATE owners SET public=? WHERE id=? AND ' + canWrite)
      .bind(body.public ? 1 : 0, owner, key, key).run();
    return changed.meta.changes ? reply(200,{owner,public:body.public}) : reply(409,{error:'watching'});
  }
  if (path === 'homes') {
    const rows = await db.prepare(`SELECT id,revision,snapshot,public,
      EXISTS (SELECT 1 FROM passkeys WHERE owner=owners.id) AS registered
      FROM owners WHERE (id=? OR snapshot IS NOT NULL) AND id IN (
        SELECT owner FROM devices WHERE token_hash=? AND revoked IS NULL
        UNION SELECT home FROM device_homes WHERE device=?
      ) ORDER BY created`).bind(owner,key,key).all();
    const homes = rows.results.map(summary);
    return reply(200,{homes,role:home.role,public:!!homes.find(h=>h.owner===owner)?.public,
      desktops:await countDesktops(db,owner,now)});
  }
  if (path === 'homes/copy') {
    // A local branch of a diverged save gets a new identity, never the
    // original passkey. This cannot grant access to any existing owner.
    try { validate(body.data); } catch { return reply(422,{error:'invalid_snapshot'}); }
    const id = crypto.randomUUID();
    await db.batch([
      db.prepare('INSERT INTO owners(id,created,opened,updated,snapshot,revision) VALUES (?,?,?,?,?,1)')
        .bind(id,now,now,now,JSON.stringify(body.data)),
      db.prepare('INSERT INTO device_homes(device,home) VALUES (?,?)').bind(key,id),
    ]);
    return reply(200,{owner:id,revision:1});
  }
  const [,purpose,step] = path.split('/');
  return step === 'options' ? begin({...ctx,home},purpose) : verify(ctx,purpose);
}
