import { validate } from '../online/snapshot.js';

const primary = 'https://nekomu.pet';
const legacy = 'https://espresso3389.github.io';
const cookie = '__Host-nekomu';
const prefix = '/api/v1/';
const maxBytes = 96 * 1024;
const hex = bytes => Array.from(bytes, byte => byte.toString(16).padStart(2, '0')).join('');
const secret = () => hex(crypto.getRandomValues(new Uint8Array(32)));
const isSecret = s => typeof s === 'string' && /^[a-f0-9]{64}$/.test(s);
async function digest(s) {
  return hex(new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s))));
}
function sessionCookie(token) {
  return cookie + '=' + token + '; Path=/; Max-Age=31536000; Secure; HttpOnly; SameSite=Lax';
}

async function readBody(request) {
  if (Number(request.headers.get('Content-Length')) > maxBytes) return null;
  const reader = request.body?.getReader();
  if (!reader) return null;
  const decoder = new TextDecoder('utf-8', { fatal: true });
  let text = '', bytes = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    bytes += value.byteLength;
    if (bytes > maxBytes) {
      await reader.cancel();
      return null;
    }
    text += decoder.decode(value, { stream: true });
  }
  return JSON.parse(text + decoder.decode());
}

// Only the device credential authorizes access to an owner. The owner
// included in an import is an extra check on the ticket, never authority.
async function authenticate(db, site, token) {
  if (!isSecret(token)) return null;
  const key = await digest(token);
  return db.prepare('SELECT owner, token_hash, revoked FROM devices WHERE token_hash=? AND site=?')
    .bind(key, site).first();
}
const active = 'EXISTS (SELECT 1 FROM devices WHERE token_hash=? AND owner=owners.id AND revoked IS NULL)';

// Static Assets can return the full MP4 for a Range request. Browsers
// need a 206 response for chapter links and seeking, particularly on iOS.
async function asset(request, env) {
  const response = await env.ASSETS.fetch(request);
  if (response.status !== 200 || response.headers.get('Content-Type') !== 'video/mp4') return response;
  const headers = new Headers(response.headers);
  headers.set('Accept-Ranges', 'bytes');
  const range = /^bytes=(\d*)-(\d*)$/.exec(request.headers.get('Range'));
  const match = request.headers.get('If-Range');
  if (request.method !== 'GET' || !range || !(range[1] || range[2]) || (match && match !== headers.get('ETag')))
    return new Response(response.body, { headers });
  const bytes = await response.arrayBuffer();
  const size = bytes.byteLength;
  const first = range[1] ? Number(range[1]) : Math.max(0, size - Number(range[2]));
  const last = range[1] && range[2] ? Math.min(Number(range[2]), size - 1) : size - 1;
  headers.delete('Content-Length');
  if (first > last) {
    headers.set('Content-Range', 'bytes */' + size);
    return new Response(null, { status: 416, headers });
  }
  headers.set('Content-Range', 'bytes ' + first + '-' + last + '/' + size);
  return new Response(new Uint8Array(bytes, first, last - first + 1), { status: 206, headers });
}

async function route(request, env) {
  const url = new URL(request.url);
  if (!url.pathname.startsWith('/api/')) return asset(request, env);
  const origin = request.headers.get('Origin');
  const headers = new Headers({ 'Cache-Control': 'no-store', Vary: 'Origin', 'X-Content-Type-Options': 'nosniff' });
  const reply = (status, body) => Response.json(body, { status, headers });
  if (url.origin !== primary || (origin !== primary && origin !== legacy)) return reply(403, { error: 'origin' });
  const site = origin === legacy ? 'legacy' : 'primary';
  if (site === 'legacy') {
    headers.set('Access-Control-Allow-Origin', legacy);
    headers.set('Access-Control-Allow-Methods', 'POST, PUT');
    headers.set('Access-Control-Allow-Headers', 'Content-Type, Authorization');
    headers.set('Access-Control-Max-Age', '600');
  }
  if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers });
  const path = url.pathname.slice(prefix.length);
  if (!url.pathname.startsWith(prefix) || url.search ||
      !['session','read','home','handoff','claim'].includes(path)) return reply(404, { error: 'route' });
  if (request.method !== (path === 'home' ? 'PUT' : 'POST')) return reply(405, { error: 'method' });
  if (request.headers.get('Content-Type')?.split(';')[0] !== 'application/json') return reply(415, { error: 'json' });
  const ip = request.headers.get('CF-Connecting-IP') ?? 'local';
  const db = env.DB;
  const auth = request.headers.get('Authorization');
  const token = site === 'legacy' ? auth?.match(/^Bearer ([a-f0-9]{64})$/)?.[1] :
    request.headers.get('Cookie')?.split(/; */).find(s => s.startsWith(cookie + '='))?.slice(cookie.length + 1);
  const issuing = path === 'session' && !token && !auth;
  const limiter = issuing ? env.REGISTRATIONS : env.REQUESTS;
  if (!(await limiter.limit({ key: ip })).success) return reply(429, { error: 'slow_down' });
  const now = Math.floor(Date.now() / 1000);
  if (issuing) {
    const value = secret(), owner = crypto.randomUUID();
    await db.batch([
      db.prepare('INSERT INTO owners (id,created) VALUES (?,?)').bind(owner, now),
      db.prepare('INSERT INTO devices (token_hash,owner,site) VALUES (?,?,?)').bind(await digest(value), owner, site),
    ]);
    if (site === 'primary') headers.set('Set-Cookie', sessionCookie(value));
    return reply(201, { owner, revision: 0, data: null, token: site === 'legacy' ? value : undefined });
  }
  const device = await authenticate(db, site, token);
  if (!device) return reply(401, { error: 'device' });
  if (device.revoked !== null) return reply(410, { error: 'moved' });
  const { owner, token_hash: key } = device;
  const read = () => db.prepare('SELECT id AS owner,revision,snapshot FROM owners WHERE id=? AND ' + active)
    .bind(owner, key).first();
  const result = row => row ? reply(200, {
    owner: row.owner, revision: row.revision, data: JSON.parse(row.snapshot),
  }) : reply(409, { error: 'changed' });
  if (path === 'session' || path === 'read') {
    if (site === 'primary') headers.set('Set-Cookie', sessionCookie(token));
    return result(await read());
  }
  let body;
  try { body = await readBody(request); } catch { return reply(400, { error: 'invalid' }); }
  if (!body) return reply(413, { error: 'size' });
  if (path === 'claim') {
    if (site !== 'primary' || !isSecret(body.ticket) || typeof body.owner !== 'string')
      return reply(403, { error: 'ticket' });
    const ticket = await digest(body.ticket);
    // A fresh first-party cookie has already made a round trip. A lost
    // response can therefore be recovered with /read. One transaction
    // consumes the ticket, replaces the old credential and frees the empty owner.
    const source = `SELECT d.owner FROM devices d JOIN owners o ON o.id=d.owner
      WHERE d.ticket_hash=? AND d.ticket_until>? AND d.owner=? AND d.ticket_revision=o.revision
      AND d.site='legacy' AND d.revoked IS NULL AND o.snapshot IS NOT NULL`;
    const [bound] = await db.batch([
      db.prepare(`UPDATE devices SET owner=(${source}) WHERE token_hash=? AND owner=? AND revoked IS NULL
        AND EXISTS (SELECT 1 FROM owners WHERE id=? AND revision=0)
        AND EXISTS (${source}) RETURNING owner`).bind(ticket, now, body.owner, key, owner, owner, ticket, now, body.owner),
      db.prepare(`UPDATE devices SET revoked=?,ticket_hash=NULL,ticket_until=NULL,ticket_revision=NULL
        WHERE ticket_hash=? AND owner=(SELECT owner FROM devices WHERE token_hash=? AND owner<>?)`)
        .bind(now, ticket, key, owner),
      db.prepare('DELETE FROM owners WHERE id=? AND revision=0 AND NOT EXISTS (SELECT 1 FROM devices WHERE owner=?)')
        .bind(owner, owner),
    ]);
    if (!bound.results.length) return reply(409, { error: 'invalid_or_used' });
    return result(await db.prepare('SELECT id AS owner,revision,snapshot FROM owners WHERE id=? AND ' + active)
      .bind(bound.results[0].owner, key).first());
  }
  if (!Number.isSafeInteger(body.revision) || body.revision < 0) return reply(400, { error: 'revision' });
  if (path === 'handoff') {
    if (site !== 'legacy') return reply(403, { error: 'site' });
    const ticket = secret();
    const created = await db.prepare(`UPDATE devices SET ticket_hash=?,ticket_until=?,ticket_revision=?
      WHERE token_hash=? AND revoked IS NULL AND EXISTS
      (SELECT 1 FROM owners WHERE id=devices.owner AND revision=? AND snapshot IS NOT NULL)`)
      .bind(await digest(ticket), now + 120, body.revision, key, body.revision).run();
    return created.meta.changes ? reply(200, { ticket }) : reply(409, { error: 'not_saved' });
  }
  try { validate(body.data); } catch { return reply(422, { error: 'invalid_snapshot' }); }
  const encoded = JSON.stringify(body.data);
  await db.prepare(`UPDATE owners SET revision=revision+1,snapshot=?,updated=?
    WHERE id=? AND revision=? AND snapshot IS NOT ? AND ${active}`)
    .bind(encoded, now, owner, body.revision, encoded, key).run();
  // Identical retries are safe, including when the previous reply was lost.
  const current = await read();
  return current?.snapshot === encoded ? reply(200, { owner, revision: current.revision }) :
    reply(409, { error: 'changed' });
}

export default {
  async fetch(request, env) {
    try { return await route(request, env); }
    catch {
      // Do not echo request headers, URLs, database diagnostics or saved cats.
      return Response.json({ error: 'unavailable' }, { status: 503, headers: { 'Cache-Control': 'no-store' } });
    }
  },
};
