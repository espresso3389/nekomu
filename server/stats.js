import { presenceGrace } from './visits.js';

const lead = 10;
const cacheSeconds = 15;
const dayOf = now => Math.floor((now + 9 * 3600) / 86400);

function dateLabel(day) {
  return new Date(day * 86400 * 1000).toISOString().slice(0, 10);
}

function safeParse(text) {
  if (!text) return null;
  try { return JSON.parse(text); } catch { return null; }
}

function tripState(trip, now) {
  if (trip.home_at - lead <= now) return 'returning';
  if (!trip.host) return 'strolling';
  if (trip.arrive_at > now) return 'heading';
  return 'visiting';
}

function bucketAdopted(n) {
  if (n <= 0) return '0';
  if (n <= 5) return String(n);
  if (n <= 10) return '6-10';
  return '11-20';
}

export async function verifyAdminToken(provided, expected) {
  if (typeof provided !== 'string' || typeof expected !== 'string' || !provided || !expected) return false;
  const enc = new TextEncoder();
  const [a, b] = await Promise.all([
    crypto.subtle.digest('SHA-256', enc.encode(provided)),
    crypto.subtle.digest('SHA-256', enc.encode(expected)),
  ]);
  const x = new Uint8Array(a), y = new Uint8Array(b);
  let diff = 0;
  for (let i = 0; i < x.length; i++) diff |= x[i] ^ y[i];
  return diff === 0;
}

let publicCache = null;

// The latest heartbeat can be from an abandoned tab. Only count the
// confirmed interval, even while the home still has its online badge.
function playtime(row, now) {
  const open = row.play_started != null;
  if (!open && row.play_total == null) return null;
  const current = open ? row.last_seen - row.play_started : 0;
  const recent = open ? Math.max(0, row.last_seen - Math.max(row.play_started, now - 86400)) : 0;
  return {
    total: (row.play_total ?? 0) + current,
    last: open ? current : row.play_last,
    past24h: (row.play_day ?? 0) + recent,
  };
}

export async function collectStats(db, now, includeAdmin = false) {
  if (!includeAdmin && publicCache && publicCache.db === db && now >= publicCache.at && now - publicCache.at < cacheSeconds) {
    return publicCache.data;
  }
  const today = dayOf(now);
  const [ownersRes, tripsRes, souvenirKindsRes, recentSouvenirsRes] = await db.batch([
    db.prepare(`SELECT
        o.id, o.created, o.updated, o.revision, o.public,
        o.snapshot IS NOT NULL AS saved,
        json_extract(o.snapshot, '$.household.count') AS room_count,
        json_extract(o.snapshot, '$.household.order') AS order_json,
        json_extract(o.snapshot, '$.household.cats') AS cats_json,
        json_extract(o.snapshot, '$.layout.active') AS room_size,
        json_extract(o.snapshot, '$.layout.finish') AS room_finish,
        EXISTS (SELECT 1 FROM passkeys p WHERE p.owner = o.id) AS has_passkey,
        pr.seen AS last_seen,
        (SELECT count(*) FROM (
          SELECT token_hash FROM devices WHERE owner = o.id AND revoked IS NULL
          UNION SELECT device FROM device_homes WHERE home = o.id
        )) AS device_count,
        (SELECT count(*) FROM souvenirs s WHERE s.home = o.id AND s.home_at <= ?) AS souvenir_count
        ${includeAdmin ? `, pr.started AS play_started,
          ps.prior_seconds + ps.ended - ps.started AS play_total,
          ps.ended - ps.started AS play_last,
          (SELECT sum(s.ended - max(s.started, ?)) FROM play_sessions s
            WHERE s.home=o.id AND s.ended>?) AS play_day` : ''}
      FROM owners o
      LEFT JOIN presence pr ON pr.home = o.id
      ${includeAdmin ? `LEFT JOIN play_sessions ps ON ps.home=o.id AND ps.ended=(
        SELECT max(ended) FROM play_sessions WHERE home=o.id)` : ''}
      ORDER BY COALESCE(o.updated, o.created) DESC, o.created DESC`)
      .bind(now, ...(includeAdmin ? [now - 86400, now - 86400] : [])),
    db.prepare(`SELECT id, origin, cat, day, host, profile, started, arrive_at, home_at
      FROM trips WHERE home_at > ? OR day = ? ORDER BY started DESC`).bind(now, today),
    db.prepare(`SELECT kind, count(*) AS count FROM souvenirs WHERE home_at <= ? GROUP BY kind`).bind(now),
    db.prepare(`SELECT id, home, kind, outfit, side, cat, home_at, seen
      FROM souvenirs WHERE home_at <= ? ORDER BY home_at DESC, id LIMIT 20`).bind(now),
  ]);

  const owners = ownersRes.results;
  const trips = tripsRes.results;
  const souvenirKindRows = souvenirKindsRes.results;
  const recentSouvenirRows = recentSouvenirsRes.results;

  const adoptedBuckets = { '0': 0, '1': 0, '2': 0, '3': 0, '4': 0, '5': 0, '6-10': 0, '11-20': 0 };
  const tempers = { ordinary: 0, lively: 0, sleepy: 0, laidBack: 0, cuddly: 0, explorer: 0 };
  const builds = { regular: 0, plump: 0, round: 0 };
  const faces = { classic: 0, exotic: 0 };
  const collars = { none: 0, red: 0, blue: 0, green: 0, yellow: 0, pink: 0, violet: 0 };
  const roomSize = { standard: 0, wide: 0 };
  const roomFinish = { wood: 0, carpet: 0, tatami: 0, garden: 0 };
  const dailyMap = new Map();
  for (let i = 13; i >= 0; i--) dailyMap.set(today - i, 0);

  let homesSaved = 0;
  let publicHomesCount = 0;
  let passkeys = 0;
  let onlineNow = 0;
  let active24h = 0;
  let active7d = 0;
  let active30d = 0;
  let adoptedCats = 0;
  let bellCount = 0;

  const publicHomes = [];
  const homeIndex = includeAdmin ? new Map() : null;
  const adminHomes = includeAdmin ? [] : null;
  const activeOutByHome = new Map();

  for (const t of trips) {
    if (t.home_at > now) {
      activeOutByHome.set(t.origin, (activeOutByHome.get(t.origin) ?? 0) + 1);
    }
  }

  for (const row of owners) {
    const createdDay = dayOf(row.created);
    if (dailyMap.has(createdDay)) dailyMap.set(createdDay, dailyMap.get(createdDay) + 1);

    const isSaved = !!row.saved;
    const isOnline = row.last_seen != null && row.last_seen >= now - presenceGrace;
    const lastActivity = Math.max(row.updated ?? 0, row.last_seen ?? 0);
    if (isSaved) homesSaved++;
    if (row.has_passkey) passkeys++;
    if (isOnline) onlineNow++;
    if (lastActivity >= now - 86400) active24h++;
    if (lastActivity >= now - 7 * 86400) active7d++;
    if (lastActivity >= now - 30 * 86400) active30d++;

    const order = safeParse(row.order_json) ?? [];
    const cats = safeParse(row.cats_json) ?? [];
    const catById = new Map(cats.map(c => [c.id, c]));

    if (isSaved) {
      adoptedCats += order.length;
      adoptedBuckets[bucketAdopted(order.length)]++;
      const size = row.room_size === 'wide' ? 'wide' : 'standard';
      roomSize[size]++;
      const finish = Object.hasOwn(roomFinish, row.room_finish) ? row.room_finish : 'wood';
      roomFinish[finish]++;

      for (const id of order) {
        const c = catById.get(id);
        const temper = c?.temper && Object.hasOwn(tempers, c.temper) ? c.temper : 'ordinary';
        tempers[temper]++;
        const build = c?.build && Object.hasOwn(builds, c.build) ? c.build : 'regular';
        builds[build]++;
        const face = c?.face && Object.hasOwn(faces, c.face) ? c.face : 'classic';
        faces[face]++;
        const collar = c?.collar && Object.hasOwn(collars, c.collar) ? c.collar : 'none';
        collars[collar]++;
        if (c?.bell) bellCount++;
      }
    }

    const isPublic = !!row.public;
    const catSummaries = (includeAdmin || (isSaved && isPublic)) ? order.map(id => {
      const c = catById.get(id);
      return {
        id,
        name: c?.name ?? `#${id}`,
        temper: c?.temper ?? 'ordinary',
        collar: c?.collar ?? null,
        bell: !!c?.bell,
        base: c?.marking?.base ?? null,
      };
    }) : null;

    if (isSaved && isPublic) {
      publicHomesCount++;
      publicHomes.push({
        online: isOnline,
        updated: row.updated,
        roomCount: row.room_count ?? null,
        adoptedCount: order.length,
        cats: catSummaries.map(({ name, temper, collar, bell, base }) => ({ name, temper, collar, bell, base })),
        roomSize: row.room_size === 'wide' ? 'wide' : 'standard',
        roomFinish: row.room_finish ?? 'wood',
        souvenirsCount: row.souvenir_count ?? 0,
        outNow: activeOutByHome.get(row.id) ?? 0,
      });
    }

    if (includeAdmin) {
      const homeEntry = {
        id: row.id.slice(0, 8),
        created: row.created,
        updated: row.updated,
        revision: row.revision,
        saved: isSaved,
        public: isPublic,
        online: isOnline,
        lastSeen: row.last_seen ?? null,
        playtime: playtime(row, now),
        passkey: !!row.has_passkey,
        devices: row.device_count ?? 0,
        roomCount: row.room_count ?? null,
        adoptedCount: order.length,
        cats: catSummaries,
        roomSize: isSaved ? (row.room_size === 'wide' ? 'wide' : 'standard') : null,
        roomFinish: isSaved ? (row.room_finish ?? 'wood') : null,
        souvenirsCount: row.souvenir_count ?? 0,
        outNow: activeOutByHome.get(row.id) ?? 0,
      };
      adminHomes.push(homeEntry);
      homeIndex.set(row.id, { shortId: homeEntry.id, cats: catById });
    }
  }

  let outNow = 0;
  let visitingNow = 0;
  let tripsToday = 0;
  const liveTrips = [];
  const adminTrips = includeAdmin ? [] : null;

  for (const t of trips) {
    if (t.day === today) tripsToday++;
    if (t.home_at <= now) continue;
    outNow++;
    const state = tripState(t, now);
    if (state === 'visiting') visitingNow++;
    const profile = safeParse(t.profile) ?? {};
    if (liveTrips.length < 30) {
      liveTrips.push({
        state,
        started: t.started,
        arriveAt: t.arrive_at,
        homeAt: t.home_at,
        temper: profile.temper ?? 'ordinary',
        build: profile.build ?? 'regular',
        face: profile.face ?? 'classic',
        collar: profile.collar ?? null,
        bell: !!profile.bell,
        coat: profile.coat ?? null,
        base: profile.marking?.base ?? null,
      });
    }
    if (includeAdmin) {
      const originInfo = homeIndex.get(t.origin);
      const hostInfo = t.host ? homeIndex.get(t.host) : null;
      const cat = originInfo?.cats.get(t.cat);
      adminTrips.push({
        origin: originInfo?.shortId ?? t.origin.slice(0, 8),
        host: hostInfo?.shortId ?? (t.host ? t.host.slice(0, 8) : null),
        catId: t.cat,
        catName: cat?.name ?? `#${t.cat}`,
        state,
        started: t.started,
        arriveAt: t.arrive_at,
        homeAt: t.home_at,
        temper: profile.temper ?? 'ordinary',
        base: profile.marking?.base ?? null,
      });
    }
  }

  const souvenirKinds = { bear: 0, bunny: 0, fish: 0 };
  let souvenirsTotal = 0;
  for (const row of souvenirKindRows) {
    if (Object.hasOwn(souvenirKinds, row.kind)) souvenirKinds[row.kind] = row.count;
    souvenirsTotal += row.count;
  }

  const recentSouvenirs = recentSouvenirRows.map(s => ({
    kind: s.kind,
    outfit: s.outfit,
    side: s.side,
    homeAt: s.home_at,
  }));

  publicHomes.sort((a, b) => Number(b.online) - Number(a.online) || (b.updated ?? 0) - (a.updated ?? 0));

  const payload = {
    now,
    day: today,
    summary: {
      homesTotal: owners.length,
      homesSaved,
      publicHomes: publicHomesCount,
      passkeys,
      onlineNow,
      active24h,
      active7d,
      active30d,
      adoptedCats,
      avgAdoptedCats: homesSaved ? Number((adoptedCats / homesSaved).toFixed(2)) : 0,
      outNow,
      visitingNow,
      strollingNow: outNow - visitingNow,
      tripsToday,
      souvenirsTotal,
    },
    distributions: {
      adoptedCount: adoptedBuckets,
      tempers,
      builds,
      faces,
      collars,
      bellCount,
      roomSize,
      roomFinish,
      souvenirKinds,
      dailyNewHomes: Array.from(dailyMap, ([d, count]) => ({ date: dateLabel(d), count })),
    },
    live: {
      trips: liveTrips,
      recentSouvenirs,
    },
    publicHomes: publicHomes.slice(0, 100),
  };

  if (!includeAdmin) {
    publicCache = { db, at: now, data: payload };
    return payload;
  }

  payload.admin = {
    homesTotal: adminHomes.length,
    homes: adminHomes.slice(0, 200),
    activeTrips: adminTrips,
    recentSouvenirs: recentSouvenirRows.map(s => {
      const info = homeIndex.get(s.home);
      const cat = info?.cats.get(s.cat);
      return {
        kind: s.kind,
        outfit: s.outfit,
        side: s.side,
        home: info?.shortId ?? s.home.slice(0, 8),
        catId: s.cat,
        catName: cat?.name ?? `#${s.cat}`,
        homeAt: s.home_at,
        seen: !!s.seen,
      };
    }),
  };
  return payload;
}
