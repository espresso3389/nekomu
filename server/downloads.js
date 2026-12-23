import { createRemoteJWKSet, jwtVerify } from 'jose';
import { digest } from './digest.js';
import { primary } from './site.js';

const issuer = 'https://token.actions.githubusercontent.com';
const keys = createRemoteJWKSet(new URL(issuer + '/.well-known/jwks'));
const repo = 'espresso3389/nekomu';
const maxSize = 25 * 1024 * 1024;
const validHash = value => typeof value === 'string' && /^[a-f0-9]{64}$/.test(value);
const platforms = {
  windows: {
    latest: 'latest.json',
    packageKey: version => 'nekomu-' + version + '.msix',
    filename: 'nekomu.msix',
    contentType: 'application/msix',
  },
  arm64: {
    latest: 'latest-arm64.json',
    packageKey: version => 'nekomu-arm64-' + version + '.msix',
    filename: 'nekomu-arm64.msix',
    contentType: 'application/msix',
  },
  macos: {
    latest: 'latest-macos.json',
    packageKey: version => 'nekomu-' + version + '.dmg',
    filename: 'nekomu.dmg',
    contentType: 'application/x-apple-diskimage',
  },
};
const routes = {
  '/desktop/update.json': { platform: platforms.windows, metadata: true },
  '/desktop/nekomu.msix': { platform: platforms.windows, metadata: false },
  '/desktop/update-arm64.json': { platform: platforms.arm64, metadata: true },
  '/desktop/nekomu-arm64.msix': { platform: platforms.arm64, metadata: false },
  '/desktop/update-macos.json': { platform: platforms.macos, metadata: true },
  '/desktop/nekomu.dmg': { platform: platforms.macos, metadata: false },
};
const error = status => new Response(null, { status, headers: { 'Cache-Control': 'no-store' } });

// MSIX uses 16-bit version components. The fourth component is always zero.
function versionNumber(value) {
  if (typeof value !== 'string' || !/^(?:0|[1-9]\d{0,4})(?:\.(?:0|[1-9]\d{0,4})){2}$/.test(value)) return null;
  const parts = value.split('.').map(Number);
  return parts.some(n => n > 65535) ? null : parts.reduce((a,b) => a * 65536 + b);
}

async function current(store, platform) {
  const info = await store.get(platform.latest, 'json');
  if (info === null) return null;
  const { version, sha256, size } = info;
  if (versionNumber(version) === null || !validHash(sha256) ||
      !Number.isSafeInteger(size) || size < 1 || size > maxSize) throw new Error('Invalid release');
  return { version, sha256, size };
}

export const isDownloadPath = pathname => Object.hasOwn(routes, pathname);

// Both the browser and the installed app read exclusively from this account.
// Keep pinned versions available while a newer update propagates.
export async function download(request, url, store, ctx) {
  const route = routes[url.pathname];
  if (!route) return error(404);
  const { platform, metadata } = route;
  if (request.method !== 'GET' && request.method !== 'HEAD') return error(405);
  const pin = metadata ? null : url.searchParams.get('v');
  if (pin !== null && versionNumber(pin) === null) return error(400);
  const cache = globalThis.caches?.default;
  const key = primary + url.pathname + (pin ? '?v=' + pin : '');
  let response = await cache?.match(key);
  if (!response) {
    const info = pin ? null : await current(store, platform);
    if (!info && !pin) return error(metadata ? 204 : 404);
    const headers = {
      'Cache-Control': pin ? 'public, max-age=86400, immutable' : 'public, max-age=60',
      'X-Content-Type-Options': 'nosniff',
    };
    if (metadata) response = Response.json(info, { headers });
    else {
      const body = await store.get(platform.packageKey(pin || info.version), 'stream');
      if (!body) return error(404);
      response = new Response(body, { headers: {
        ...headers, 'Content-Type': platform.contentType, 'Content-Disposition': `attachment; filename="${platform.filename}"`,
      } });
    }
    if (cache && ctx && request.method === 'GET') ctx.waitUntil(cache.put(key, response.clone()));
  }
  // Keep the 60-second copy in the Worker cache. On a hit Cloudflare can
  // raise max-age to the zone's browser TTL, so override it on the way out.
  if (metadata || request.method === 'HEAD') {
    const reply = new Response(request.method === 'HEAD' ? null : response.body, response);
    if (metadata) reply.headers.set('Cache-Control', 'no-store');
    return reply;
  }
  return response;
}

// Only the release job of this repository can upload. Bind its short-lived
// identity token to the signed file and destination. The Windows tag covers
// both packages, but a token for one cannot publish to the other's feed.
export async function publish(request, env, url) {
  if (request.method !== 'PUT') return error(405);
  if (request.headers.has('Origin')) return error(403);
  const token = request.headers.get('Authorization')?.match(/^Bearer (\S+)$/)?.[1];
  const sha256 = request.headers.get('X-Nekomu-SHA256');
  if (!token || !validHash(sha256)) return error(401);
  if (!(await env.REGISTRATIONS.limit({key: request.headers.get('CF-Connecting-IP') || 'local'})).success) return error(429);
  let claims;
  try {
    ({payload: claims} = await jwtVerify(token, keys, {
      issuer, audience: primary + url.pathname + '/' + sha256,
      algorithms: ['RS256'], requiredClaims: ['exp', 'iat'], maxTokenAge: '5m',
    }));
  } catch { return error(401); }
  const match = /^refs\/tags\/(windows|macos)-v(.+)$/.exec(claims.ref);
  const arm64 = url.pathname.endsWith('/arm64');
  if (arm64 && match?.[1] !== 'windows') return error(403);
  const platform = arm64 ? platforms.arm64 : match && platforms[match[1]];
  const version = match?.[2];
  const number = versionNumber(version);
  if (!platform || number === null || claims.repository !== repo || claims.repository_id !== '1498025339' ||
      claims.repository_owner_id !== '1311400' || claims.event_name !== 'push' ||
      claims.environment !== 'release' || claims.ref_type !== 'tag' ||
      claims.workflow_ref !== repo + '/.github/workflows/desktop.yml@' + claims.ref) return error(403);
  const size = Number(request.headers.get('Content-Length'));
  if (!Number.isSafeInteger(size) || size < 1 || size > maxSize) return error(413);
  const bytes = await request.arrayBuffer();
  if (bytes.byteLength !== size || (await digest(bytes)) !== sha256) return error(422);
  const store = env.DESKTOP;
  const latest = await current(store, platform);
  if (latest && number <= versionNumber(latest.version)) {
    if (version === latest.version && sha256 === latest.sha256) return Response.json(latest);
    return error(409);
  }
  const key = platform.packageKey(version);
  const existing = await store.getWithMetadata(key,'stream');
  if (existing.value) {
    if (existing.metadata?.sha256 !== sha256) return error(409);
  } else await store.put(key, bytes, {metadata: {sha256}});
  const info = { version, sha256, size };
  await store.put(platform.latest, JSON.stringify(info));
  return Response.json(info);
}
