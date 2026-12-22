import { createRemoteJWKSet, jwtVerify } from 'jose';
import { primary } from './site.js';

const issuer = 'https://token.actions.githubusercontent.com';
const keys = createRemoteJWKSet(new URL(issuer + '/.well-known/jwks'));
const repo = 'espresso3389/nekomu';
const maxSize = 25 * 1024 * 1024;
const validHash = value => typeof value === 'string' && /^[a-f0-9]{64}$/.test(value);
const packageKey = version => 'nekomu-' + version + '.msix';
const error = status => new Response(null, { status, headers: { 'Cache-Control': 'no-store' } });

// MSIX uses 16-bit version components. The fourth component is always zero.
function versionNumber(value) {
  if (typeof value !== 'string' || !/^(?:0|[1-9]\d{0,4})(?:\.(?:0|[1-9]\d{0,4})){2}$/.test(value)) return null;
  const parts = value.split('.').map(Number);
  return parts.some(n => n > 65535) ? null : parts.reduce((a,b) => a * 65536 + b);
}

async function current(store) {
  const info = await store.get('latest.json', 'json');
  if (info === null) return null;
  const { version, sha256, size } = info;
  if (versionNumber(version) === null || !validHash(sha256) ||
      !Number.isSafeInteger(size) || size < 1 || size > maxSize) throw new Error('Invalid release');
  return { version, sha256, size };
}

// Both the browser and the installed app read exclusively from this account.
// Keep pinned versions available while a newer update propagates.
export async function download(request, url, store, ctx) {
  const metadata = url.pathname === '/desktop/update.json';
  if (request.method !== 'GET' && request.method !== 'HEAD') return error(405);
  const pin = metadata ? null : url.searchParams.get('v');
  if (pin !== null && versionNumber(pin) === null) return error(400);
  const cache = globalThis.caches?.default;
  const key = primary + url.pathname + (pin ? '?v=' + pin : '');
  let response = await cache?.match(key);
  if (!response) {
    const info = pin ? null : await current(store);
    if (!info && !pin) return error(metadata ? 204 : 404);
    const headers = {
      'Cache-Control': pin ? 'public, max-age=86400, immutable' : 'public, max-age=60',
      'X-Content-Type-Options': 'nosniff',
    };
    if (metadata) response = Response.json(info, { headers });
    else {
      const body = await store.get(packageKey(pin || info.version), 'stream');
      if (!body) return error(404);
      response = new Response(body, { headers: {
        ...headers, 'Content-Type': 'application/msix', 'Content-Disposition': 'attachment; filename="nekomu.msix"',
      } });
    }
    if (cache && ctx && request.method === 'GET') ctx.waitUntil(cache.put(key, response.clone()));
  }
  return request.method === 'HEAD' ? new Response(null, { headers: response.headers }) : response;
}

// Only the release job of this repository can upload. Bind its short-lived
// identity token to the hash of the signed file and derive the version from
// the verified tag. No Cloudflare account credentials are held in CI.
export async function publish(request, env) {
  if (request.method !== 'PUT') return error(405);
  if (request.headers.has('Origin')) return error(403);
  const token = request.headers.get('Authorization')?.match(/^Bearer (\S+)$/)?.[1];
  const sha256 = request.headers.get('X-Nekomu-SHA256');
  if (!token || !validHash(sha256)) return error(401);
  if (!(await env.REGISTRATIONS.limit({key: request.headers.get('CF-Connecting-IP') || 'local'})).success) return error(429);
  let claims;
  try {
    ({payload: claims} = await jwtVerify(token, keys, {
      issuer, audience: primary + '/api/v1/desktop/publish/' + sha256,
      algorithms: ['RS256'], requiredClaims: ['exp', 'iat'], maxTokenAge: '5m',
    }));
  } catch { return error(401); }
  const version = /^refs\/tags\/desktop-v(.+)$/.exec(claims.ref)?.[1];
  const number = versionNumber(version);
  if (number === null || claims.repository !== repo || claims.repository_id !== '1498025339' ||
      claims.repository_owner_id !== '1311400' || claims.event_name !== 'push' ||
      claims.environment !== 'release' || claims.ref_type !== 'tag' ||
      claims.workflow_ref !== repo + '/.github/workflows/desktop.yml@' + claims.ref) return error(403);
  const size = Number(request.headers.get('Content-Length'));
  if (!Number.isSafeInteger(size) || size < 1 || size > maxSize) return error(413);
  const bytes = await request.arrayBuffer();
  if (bytes.byteLength !== size || new Uint8Array(await crypto.subtle.digest('SHA-256',bytes)).toHex() !== sha256)
    return error(422);
  const store = env.DESKTOP;
  const latest = await current(store);
  if (latest && number <= versionNumber(latest.version)) {
    if (version === latest.version && sha256 === latest.sha256) return Response.json(latest);
    return error(409);
  }
  const key = packageKey(version);
  const existing = await store.getWithMetadata(key,'stream');
  if (existing.value) {
    if (existing.metadata?.sha256 !== sha256) return error(409);
  } else await store.put(key, bytes, {metadata: {sha256}});
  const info = { version, sha256, size };
  await store.put('latest.json', JSON.stringify(info));
  return Response.json(info);
}
