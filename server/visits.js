import { toy } from '../online/snapshot.js';
import { desktopPlans } from './desktops.js';

// A cat has its own daily allowance, including when its home is opened
// on another device. Midnight in Japan starts the next calendar day.
const dayOf = now => Math.floor((now + 9 * 3600) / 86400);
const capacity = 10;
export const presenceGrace = 45;
const lead = 10;
const player = `EXISTS (SELECT 1 FROM owners o WHERE o.id=? AND NOT EXISTS
  (SELECT 1 FROM passkeys p WHERE p.owner=o.id AND p.writer IS NOT ?))`;

async function updatePresence({db,owner,key,now,body}) {
  const visible = body.visible === true;
  const cutoff = now - presenceGrace;
  // Archive an expired session on the next heartbeat, or close this device's
  // session on hide. A missing goodbye never extends play through an absence.
  const close = db.prepare(`INSERT INTO play_sessions(home,started,ended,prior_seconds)
    SELECT home, started, CASE WHEN seen < ? THEN seen ELSE ? END,
      COALESCE((SELECT prior_seconds + ended - started FROM play_sessions
        WHERE home=? ORDER BY ended DESC LIMIT 1), 0)
    FROM presence WHERE home=? AND started IS NOT NULL
      AND ${visible ? 'seen < ?' : 'seen <= ? AND device=?'} AND ${player}
    ON CONFLICT(home,ended) DO NOTHING`)
    .bind(cutoff,now,owner,owner,...(visible ? [cutoff] : [now,key]),owner,key);
  // Ignore a delayed heartbeat that predates a committed close or a newer
  // heartbeat. It must not reopen a period already included in the total.
  const next = visible
    ? db.prepare(`INSERT INTO presence(home,device,seen,started) SELECT ?,?,?,? WHERE ${player}
        AND NOT EXISTS (SELECT 1 FROM play_sessions WHERE home=? AND ended>?)
        ON CONFLICT(home) DO UPDATE SET device=excluded.device, seen=excluded.seen,
          started=CASE WHEN presence.seen >= ? THEN COALESCE(presence.started,excluded.started)
            ELSE excluded.started END
        WHERE excluded.seen >= presence.seen`).bind(owner,key,now,now,owner,key,owner,now,cutoff)
    : db.prepare(`DELETE FROM presence WHERE home=? AND device=? AND seen<=? AND ${player}`)
        .bind(owner,key,now,owner,key);
  await db.batch([close,next]);
}

function duration(temper,shortWalk) {
  const draw = crypto.getRandomValues(new Uint32Array(2));
  const short = shortWalk || draw[0] / 4294967296 < (temper === 'explorer' ? 0.12 : 0.35);
  return short ? 90 + draw[1] % 211 : 360 + draw[1] % 3241;
}

// A single SQL statement reserves a slot. Two simultaneous matches for
// the same host see each other's committed counts, including inbound trips.
async function match(db,owner,key,now) {
  await db.prepare(`UPDATE trips SET host=?, arrive_at=? WHERE id=(
    SELECT t.id FROM trips t JOIN presence p ON p.home=t.origin
    WHERE t.host IS NULL AND t.origin<>? AND p.device<>? AND p.seen>=?
      AND t.home_at>? AND NOT EXISTS (
        SELECT 1 FROM device_homes WHERE device=? AND home=t.origin)
      AND NOT EXISTS (SELECT 1 FROM devices WHERE token_hash=? AND owner=t.origin)
      AND NOT EXISTS (SELECT 1 FROM device_homes WHERE device=p.device AND home=?)
      AND NOT EXISTS (SELECT 1 FROM devices WHERE token_hash=p.device AND owner=?)
    ORDER BY t.started LIMIT 1)
    AND (SELECT count(*) FROM trips WHERE host=? AND home_at>?) < ?
    AND EXISTS (SELECT 1 FROM presence WHERE home=? AND device=? AND seen>=?)
    AND ${player}`)
    .bind(owner,now+lead,owner,key,now-presenceGrace,now+3*lead,key,key,owner,owner,
      owner,now,capacity,owner,key,now-presenceGrace,owner,key).run();
}

const itemFields = 'id AS itemId,kind,side,outfit,cat,seed,home_at AS at,trip';

// Only the host simulates the pickup. Verify the stay and the host's
// saved favourites in the same statement that moves the toy. Starting
// the return in the same transaction also closes the window for a retry.
async function takeToy({db,key,owner,now,reply,body}) {
  const {item,trip} = body;
  if (typeof trip !== 'string' || !toy(item,true) || item.outfit === undefined ||
      !/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/.test(item.itemId))
    return reply(400,{error:'toy'});
  const {itemId,kind,side,outfit} = item;
  const back = now+lead;
  const [,,receipt] = await db.batch([
    db.prepare(`INSERT OR IGNORE INTO souvenirs(id,kind,side,outfit,home,cat,seed,trip,home_at)
      SELECT ?,?,?,?,origin,cat,json_extract(profile,'$.marking.seed'),id,?
      FROM trips WHERE id=? AND host=? AND arrive_at<? AND home_at>?
      AND ${player} AND NOT EXISTS (
        SELECT 1 FROM owners o,json_each(o.snapshot,'$.household.cats') c
        WHERE o.id=? AND json_extract(c.value,'$.favorite.itemId')=?)
      ON CONFLICT(id) DO UPDATE SET home=excluded.home, cat=excluded.cat, seed=excluded.seed,
        trip=excluded.trip, home_at=excluded.home_at, seen=0
      WHERE souvenirs.home=? AND souvenirs.home_at<=? AND souvenirs.kind=excluded.kind
        AND souvenirs.side=excluded.side AND souvenirs.outfit=excluded.outfit`)
      .bind(itemId,kind,side,outfit,back,trip,owner,now,back,owner,key,owner,itemId,owner,now),
    db.prepare(`UPDATE trips SET home_at=? WHERE id=? AND host=? AND home_at>?
      AND EXISTS (SELECT 1 FROM souvenirs WHERE trip=trips.id AND id=? AND home_at=?)`)
      .bind(back,trip,owner,back,itemId,back),
    db.prepare(`SELECT 1 FROM souvenirs s JOIN trips t ON t.id=s.trip
      WHERE t.host=? AND t.id=? AND s.id=? AND s.kind=? AND s.side=? AND s.outfit=?`)
      .bind(owner,trip,itemId,kind,side,outfit),
  ]);
  return reply(200,{taken:receipt.results.length===1});
}

export async function visits(ctx,path,home) {
  const {db,key,owner,now,reply,body} = ctx;
  const day = dayOf(now);
  const watching = home.role === 'watching';
  if (path === 'visits/items') {
    const offset = body.offset ?? 0;
    if (!Number.isSafeInteger(offset) || offset<0) return reply(400,{error:'offset'});
    const {results} = await db.prepare(`SELECT ${itemFields} FROM souvenirs
      WHERE home=? AND home_at<=? ORDER BY home_at DESC,id LIMIT 21 OFFSET ?`)
      .bind(owner,now,offset).all();
    return reply(200,{items:results.slice(0,20),more:results.length>20});
  }
  if (watching && path !== 'visits') return reply(409,{error:'watching'});
  if (path === 'visits/take') return takeToy(ctx);
  if (!watching && Array.isArray(body.received) && body.received.length) {
    await db.prepare(`UPDATE souvenirs SET seen=1 WHERE home=? AND seen=0 AND home_at<=?
      AND trip IN (SELECT value FROM json_each(?)) AND ${player}`)
      .bind(owner,now,JSON.stringify(body.received.slice(0,20)),owner,key).run();
  }
  if (!watching) await updatePresence(ctx);
  // Heartbeats only need to know whether a visit is possible. Randomly
  // order the eligible homes only for an actual departure.
  const host = !watching && body.visible === true && await db.prepare(`SELECT p.home,p.device FROM presence p
      WHERE p.home<>? AND p.device<>? AND p.seen>=?
      AND (SELECT count(*) FROM trips WHERE host=p.home AND home_at>?)<?
      AND NOT EXISTS (SELECT 1 FROM devices WHERE token_hash=? AND owner=p.home)
      AND NOT EXISTS (SELECT 1 FROM device_homes WHERE device=? AND home=p.home)
      AND NOT EXISTS (SELECT 1 FROM devices WHERE token_hash=p.device AND owner=?)
      AND NOT EXISTS (SELECT 1 FROM device_homes WHERE device=p.device AND home=?)
      ${path === 'visits/go' ? 'ORDER BY random()' : ''} LIMIT 1`)
    .bind(owner,key,now-presenceGrace,now,capacity,key,key,owner,owner).first();
  if (path === 'visits/go') {
    const h = JSON.parse(home.snapshot)?.household;
    if (!h || !h.order.includes(body.cat) || home.revision !== body.revision || body.visible !== true)
      return reply(409,{error:'changed'});
    const pet = h.cats.find(p => p.id === body.cat);
    if (!pet) return reply(409,{error:'profile'});
    // The visitor is a rendering snapshot. Never share a home identifier,
    // authentication data, journals, relationship scores or item ownership.
    const {id,coat,face,build,temper,marking,collar,bell} = pet;
    const profile = JSON.stringify({id,coat,face,build,temper,marking,collar,bell});
    // The desktop may already expect this cat. Be back before that.
    const [from] = (await desktopPlans(db,owner,now)).find(p => p.cat === id)?.plan[0] ?? [Infinity];
    if (from < now+120) return reply(409,{error:'already_out'});
    const back = Math.min(from,now+duration(temper,!host || h.count === 1));
    const trip = crypto.randomUUID();
    const inserted = await db.prepare(`INSERT OR IGNORE INTO trips
      (id,origin,cat,day,profile,started,arrive_at,home_at)
      SELECT ?,?,?,?,?,?,?,? WHERE ${player}
      AND EXISTS (SELECT 1 FROM owners WHERE id=? AND revision=?)
      AND NOT EXISTS (SELECT 1 FROM trips WHERE origin=? AND cat=? AND home_at>?)`)
      .bind(trip,owner,id,day,profile,now,now+lead,back,owner,key,
        owner,home.revision,owner,id,now).run();
    if (!inserted.meta.changes) return reply(409,{error:'already_out'});
    // Prefer a currently visible host. With no host the cat can still go
    // for a stroll. A home that opens later may receive the cat.
    if (host) await match(db,host.home,host.device,now);
    await db.prepare('DELETE FROM trips WHERE origin=? AND day<? AND home_at<=?').bind(owner,day-1,now).run();
  } else if (path === 'visits/recall') {
    if (typeof body.trip !== 'string') return reply(400,{error:'trip'});
    await db.prepare(`UPDATE trips SET home_at=min(home_at,?) WHERE id=? AND origin=? AND home_at>?
      AND ${player}`).bind(now+15,body.trip,owner,now,owner,key).run();
  }
  if (!watching && body.visible === true) await match(db,owner,key,now);
  const [out,guests,items] = await db.batch([
    db.prepare(`SELECT id,cat,day,home_at AS until,host IS NOT NULL AND arrive_at<=? AND arrive_at<home_at-? AS visited
      FROM trips WHERE origin=? AND (day=? OR home_at>?) ORDER BY started`).bind(now,lead,owner,day,now),
    db.prepare(`SELECT id,profile,arrive_at AS arrival,home_at-? AS until FROM trips
      WHERE host=? AND home_at>? AND arrive_at<home_at-? ORDER BY arrive_at LIMIT ?`)
      .bind(lead,owner,now+lead,lead,capacity),
    db.prepare(`SELECT ${itemFields},seen FROM souvenirs WHERE home=? AND
      (seen=0 OR home_at>=?) ORDER BY seen,home_at DESC LIMIT 40`).bind(owner,day*86400-32400),
  ]);
  return reply(200,{now,day,watching,nearby:!!host,desktop:await desktopPlans(db,owner,now),out:out.results,items:items.results,
    guests:guests.results.map(g=>({...g,profile:JSON.parse(g.profile)}))});
}
