import { validate } from '../online/snapshot.js';
import { canWrite, manageHome, readHome } from './homes.js';
import { visitHome } from './desktops.js';
import { deleteUnused } from './retention.js';
import { collectStats, verifyAdminToken } from './stats.js';

import { installer, official, primary } from './site.js';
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

// The home selector is only meaningful for an authenticated device.
async function authenticate(db, site, token) {
  if (!isSecret(token)) return null;
  const key = await digest(token);
  return db.prepare('SELECT owner, token_hash, revoked FROM devices WHERE token_hash=? AND site=?')
    .bind(key, site).first();
}
const extraPaths = ['homes/delete','visits','visits/go','visits/recall','visits/take','visits/items',
  'desktop/allow','desktop/stop',
  'homes', 'homes/copy', 'homes/import','homes/resume','homes/public',
  'passkey/enroll/options','passkey/enroll/verify','passkey/open/options','passkey/open/verify'];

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

function desktopVersion(value) {
  return typeof value === 'string' && /^(?:0|[1-9]\d{0,4})(?:\.(?:0|[1-9]\d{0,4})){2}$/.test(value)
    && value.split('.').every(n => Number(n) <= 65535);
}

// Only the two release fields needed by the app. The download host and
// package filename stay fixed, including when a newer release appears.
async function desktopUpdate(request) {
  if (request.method !== 'GET') return new Response(null, { status: 405 });
  const response = await fetch(new URL('update.json', installer).href, { cf: { cacheTtlByStatus: { '200-299': 300 } } });
  const unavailable = () => new Response(null, { status: response.status === 404 ? 204 : 502,
    headers: { 'Cache-Control': 'no-store' } });
  if (!response.ok) return unavailable();
  const info = await response.json().catch(() => null);
  if (!desktopVersion(info?.version) || !isSecret(info?.sha256)) return unavailable();
  return Response.json({ version: info.version, sha256: info.sha256 }, { headers: { 'Cache-Control': 'public, max-age=300' } });
}

// Windows opens a package only if it comes with the right type.
async function download(request) {
  if (!['GET', 'HEAD'].includes(request.method)) return new Response(null, { status: 405 });
  const version = new URL(request.url).searchParams.get('v');
  if (version !== null && !desktopVersion(version)) return new Response(null, { status: 400 });
  const url = version ? installer.replace('/latest/download/', '/download/desktop-v' + version + '/') : installer;
  const response = await fetch(url, { method: request.method, cf: { cacheTtlByStatus: { '200-299': 300 } } });
  if (!response.ok) return new Response('Not available', { status: response.status === 404 ? 404 : 502, headers: { 'Cache-Control': 'no-store' } });
  const headers = new Headers({
    'Content-Type': 'application/msix', 'Content-Disposition': 'attachment; filename="nekomu.msix"',
    'Cache-Control': 'public, max-age=300', 'X-Content-Type-Options': 'nosniff',
  });
  const size = response.headers.get('Content-Length');
  if (size) headers.set('Content-Length', size);
  return new Response(response.body, { headers });
}

async function route(request, env) {
  const url = new URL(request.url);
  if (official && url.pathname === '/desktop/update.json') return desktopUpdate(request);
  if (official && url.pathname === '/desktop/nekomu.msix') return download(request);
  if (!url.pathname.startsWith('/api/')) return asset(request, env);
  const origin = request.headers.get('Origin');
  const headers = new Headers({ 'Cache-Control': 'no-store', Vary: 'Origin', 'X-Content-Type-Options': 'nosniff' });
  const reply = (status, body) => Response.json(body, { status, headers });
  if (url.origin !== primary) return reply(403, { error: 'origin' });
  const ip = request.headers.get('CF-Connecting-IP') ?? 'local';
  const now = Math.floor(Date.now() / 1000);
  if (url.pathname === prefix + 'stats' && !url.search) {
    if (origin && origin !== primary) return reply(403, { error: 'origin' });
    if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers });
    if (request.method !== 'GET') return reply(405, { error: 'method' });
    if (!(await env.REQUESTS.limit({ key: ip })).success) return reply(429, { error: 'slow_down' });
    headers.set('Cache-Control', 'public, max-age=30');
    return reply(200, await collectStats(env.DB, now, false));
  }
  // The desktop app is not a page. A browser always names an origin here, so
  // no website can use this route, and the cookie is never looked at.
  if (['desktop/home','desktop/leave'].some(p => url.pathname === prefix + p) && !url.search) {
    if (origin !== null) return reply(403, { error: 'origin' });
    if (request.method !== 'POST') return reply(405, { error: 'method' });
    if (!(await env.REQUESTS.limit({ key: ip })).success) return reply(429, { error: 'slow_down' });
    const bearer = request.headers.get('Authorization')?.match(/^Bearer (.+)$/)?.[1];
    if (!isSecret(bearer)) return reply(401, { error: 'desktop' });
    let cat, soon;
    if (request.headers.get('Content-Type')?.split(';')[0] === 'application/json') {
      try { ({ cat, soon } = await readBody(request)); } catch { return reply(400, { error: 'invalid' }); }
      if (cat !== undefined && cat !== null && !Number.isSafeInteger(cat)) return reply(400, { error: 'cat' });
    }
    return visitHome({ db: env.DB, now, reply, key: await digest(bearer), cat, soon: soon === true }, url.pathname.slice(prefix.length));
  }
  if (origin !== primary) return reply(403, { error: 'origin' });
  if (url.pathname === prefix + 'stats/admin' && !url.search) {
    if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers });
    if (request.method !== 'POST') return reply(405, { error: 'method' });
    if (!(await env.REGISTRATIONS.limit({ key: ip })).success) return reply(429, { error: 'slow_down' });
    if (!env.ADMIN_TOKEN) return reply(404, { error: 'route' });
    const bearer = request.headers.get('Authorization')?.match(/^Bearer (.+)$/)?.[1] ?? '';
    if (!(await verifyAdminToken(bearer, env.ADMIN_TOKEN))) return reply(403, { error: 'admin' });
    return reply(200, await collectStats(env.DB, now, true));
  }
  const site = 'primary';
  if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers });
  const path = url.pathname.slice(prefix.length);
  if (!url.pathname.startsWith(prefix) || url.search ||
      !['session','read','home',...extraPaths].includes(path)) return reply(404, { error: 'route' });
  if (request.method !== (path === 'home' ? 'PUT' : 'POST')) return reply(405, { error: 'method' });
  if (request.headers.get('Content-Type')?.split(';')[0] !== 'application/json') return reply(415, { error: 'json' });
  const db = env.DB;
  const auth = request.headers.get('Authorization');
  const token = request.headers.get('Cookie')?.split(/; */).find(s => s.startsWith(cookie + '='))?.slice(cookie.length + 1);
  const issuing = path === 'session' && !token && !auth;
  const limiter = issuing || path === 'homes/copy' || path.endsWith('/options') ? env.REGISTRATIONS : env.REQUESTS;
  if (!(await limiter.limit({ key: ip })).success) return reply(429, { error: 'slow_down' });
  if (issuing) {
    const value = secret(), owner = crypto.randomUUID();
    await db.batch([
      db.prepare('INSERT INTO owners (id,created,opened) VALUES (?,?,?)').bind(owner, now, now),
      db.prepare('INSERT INTO devices (token_hash,owner,site) VALUES (?,?,?)').bind(await digest(value), owner, site),
    ]);
    headers.set('Set-Cookie', sessionCookie(value));
    return reply(201, { owner, revision: 0, data: null });
  }
  const device = await authenticate(db, site, token);
  if (!device) return reply(401, { error: 'device' });
  if (device.revoked !== null) return reply(410, { error: 'moved' });
  const key = device.token_hash;
  // A selected home must still be authorized by this browser's device.
  const selected = request.headers.get('X-Nekomu-Home');
  const owner = selected || device.owner;
  if (selected && await db.prepare('SELECT 1 FROM deleted_homes WHERE id=?').bind(selected).first())
    return reply(410, { error: 'deleted' });
  const read = () => readHome(db,key,owner,now);
  const result = row => row ? reply(200, {
    owner: row.owner, revision: row.revision, data: JSON.parse(row.snapshot), role: row.role || undefined,
  }) : reply(409, { error: 'changed' });
  if (path === 'session' || path === 'read') {
    headers.set('Set-Cookie', sessionCookie(token));
    return result(await read());
  }
  let body;
  try { body = await readBody(request); } catch { return reply(400, { error: 'invalid' }); }
  if (!body) return reply(413, { error: 'size' });
  if (extraPaths.includes(path)) return manageHome({db,key,owner,now,reply,body},path);
  if (!Number.isSafeInteger(body.revision) || body.revision < 0) return reply(400, { error: 'revision' });
  try { validate(body.data); } catch { return reply(422, { error: 'invalid_snapshot' }); }
  const encoded = JSON.stringify(body.data);
  await db.prepare(`UPDATE owners SET revision=revision+1,snapshot=?,updated=?
    WHERE id=? AND revision=? AND snapshot IS NOT ? AND ${canWrite}
    AND NOT EXISTS (SELECT 1 FROM trips WHERE origin=owners.id AND home_at>?
      AND cat NOT IN (SELECT value FROM json_each(?, '$.household.order')))`)
    .bind(encoded, now, owner, body.revision, encoded, key, key,now,encoded).run();
  // Identical retries are safe, including when the previous reply was lost.
  const current = await read();
  if (current?.role === 'watching') return reply(409,{error:'watching'});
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
  async scheduled(event, env) {
    console.log('unused homes deleted: ' + await deleteUnused(env.DB, Math.floor(event.scheduledTime / 1000)));
  },
};
