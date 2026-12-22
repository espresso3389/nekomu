import { markOpened } from './retention.js';

// The desktop app shows cats from one home. Its key can read how the family
// looks and arrange outings. It cannot save, visit, open the journal or stand in for a browser.
const isKey = s => typeof s === 'string' && /^[a-f0-9]{64}$/.test(s);
// An approval that no app picks up lapses.
const pickup = 600;
const most = 5;
// An outing lasts one to three hours, with 15 to 45 minutes at home in between.
const between = (low,high) => low + crypto.getRandomValues(new Uint32Array(1))[0] % (high-low+1);
const horizon = 86400;
const live = '(seen IS NOT NULL OR created>?)';

export async function countDesktops(db, home, now) {
  return (await db.prepare('SELECT count(*) AS n FROM desktops WHERE home=? AND ' + live)
    .bind(home,now-pickup).first()).n;
}

// Called for a browser that has already been shown to hold this home.
export async function manageDesktops({db,owner,now,reply,body},path,home) {
  if (path === 'desktop/stop') {
    await db.prepare('DELETE FROM desktops WHERE home=?').bind(owner).run();
    return reply(200,{desktops:0});
  }
  if (!isKey(body.key)) return reply(400,{error:'key'});
  if (!family(home.snapshot).length) return reply(409,{error:'no_cats'});
  await db.batch([
    db.prepare('DELETE FROM desktops WHERE NOT ' + live).bind(now-pickup),
    db.prepare('INSERT INTO desktops(token_hash,home,created) VALUES (?,?,?) ON CONFLICT(token_hash) DO NOTHING')
      .bind(body.key,owner,now),
    // Forget the ones that have been away longest, such as an old computer.
    db.prepare(`DELETE FROM desktops WHERE home=? AND token_hash NOT IN (SELECT token_hash FROM desktops
      WHERE home=? ORDER BY COALESCE(seen,created) DESC, token_hash=? DESC LIMIT ${most})`).bind(owner,owner,body.key),
  ]);
  const saved = await db.prepare('SELECT home FROM desktops WHERE token_hash=?').bind(body.key).first();
  return saved?.home === owner ? reply(200,{desktops:await countDesktops(db,owner,now)}) : reply(409,{error:'changed'});
}

// `toys` adds the favourite plush of each cat, which it may bring along.
function family(snapshot, toys = false) {
  const h = JSON.parse(snapshot ?? 'null')?.household;
  // Saves from before adoption list cats that nobody has taken in yet.
  if (!h?.owned) return [];
  return h.order.map(id => {
    const {name,coat,temper,face,build,marking,collar,bell,favorite} = h.cats.find(p => p.id === id) ?? {};
    const toy = toys && favorite ? {favorite:{kind:favorite.kind,side:favorite.side,outfit:favorite.outfit ?? 0}} : null;
    return {id,name,coat,temper,face,build,marking,collar,bell,...toy};
  });
}

// Settled times never move. New outings are only added at the end.
function extend(plan, now) {
  const next = plan.filter(([,until]) => until > now);
  if (!next.length) next.push([now,now+between(3600,10800)]);
  while (next.at(-1)[1] < now+horizon) {
    const from = next.at(-1)[1] + between(900,2700);
    next.push([from,from+between(3600,10800)]);
  }
  return next;
}

// Whoever feels like it goes out for ten minutes to an hour. Each of up to three
// seats has its own rhythm, so that sometimes one cat is on the desktop and
// sometimes a few are. The first seat is hardly ever empty. All times are in
// seconds: how long a seat stays empty at first and in between.
const seats = [[[0,0],[10,50]], [[60,600],[120,1500]], [[300,1800],[600,3600]]];
const rest = 900;
// `taken` holds the outings of the same cats to other desktops.
function wander(outings, taken, ids, now) {
  const next = outings.filter(([cat,,until]) => until > now && ids.includes(cat));
  for (const [seat,[first,pause]] of seats.slice(0,ids.length).entries()) {
    const own = next.filter(o => o[3] === seat).map(o => o[2]);
    let end = own.length ? Math.max(...own) : now, gap = own.length ? pause : first;
    while (end < now+horizon) {
      const from = end + between(...gap), until = from + between(600,3600);
      const free = ids.filter(cat => ![...next,...taken].some(o => o[0] === cat && from < o[2]+rest && o[1] < until+rest));
      // Those who have been at home for longest take turns.
      const last = cat => Math.max(0,...next.filter(o => o[0] === cat && o[1] < from).map(o => o[2]));
      free.sort((a,b) => last(a)-last(b));
      if (free.length) next.push([free[between(0,Math.ceil(free.length/2)-1)],from,until,seat]);
      // With everybody busy, this seat stays empty a little longer.
      end = free.length ? until : from+60;
      gap = pause;
    }
  }
  return next.sort((a,b) => a[1]-b[1]);
}
const byCat = (outings, now) => [...new Set(outings.map(([cat]) => cat))].map(cat =>
  ({cat,plan:outings.filter(o => o[0] === cat && o[2] > now).map(([,from,until]) => [from,until])})).filter(p => p.plan.length);

const outingsOf = ({cat,plan,party}) => party ? JSON.parse(party) : cat === null ? []
  : JSON.parse(plan).map(outing => [cat,...outing]);

export async function desktopPlans(db,home,now) {
  const {results} = await db.prepare('SELECT cat,plan,party FROM desktops WHERE home=? AND plan_until>?')
    .bind(home,now).all();
  return byCat(results.flatMap(outingsOf).sort((a,b) => a[1]-b[1]),now);
}

// What the other desktops of this home have arranged. An update goes through
// only if that is still the same, so no cat is ever in two places.
const elsewhere = `(SELECT json_group_array(json_object('cat',cat,'plan',plan,'party',party)) FROM
  (SELECT cat,plan,party FROM desktops WHERE home=? AND token_hash<>? ORDER BY token_hash))`;
async function arrange(db,home,key,cats,soon,now) {
  const old = await db.prepare(`SELECT party,${elsewhere} AS others FROM desktops WHERE token_hash=?`).bind(home,key,key).first();
  if (!old) return;
  const taken = JSON.parse(old.others).flatMap(outingsOf);
  let agreed = old.party ? JSON.parse(old.party) : [];
  // Just connected, somebody comes right away.
  if (soon && !agreed.some(([,from,until]) => from <= now && now < until)) agreed = agreed.filter(o => o[3]);
  const outings = wander(agreed,taken,cats.map(p => p.id),now), party = JSON.stringify(outings);
  await db.batch([
    db.prepare(`UPDATE desktops SET cat=NULL,plan=NULL,party=?,plan_until=? WHERE token_hash=? AND party IS ? AND ${elsewhere} IS ?`)
      .bind(party,Math.max(now,...outings.map(o => o[2])),key,old.party,home,key,old.others),
    // Cats out visiting are called back in time, just as from the room.
    ...byCat(outings,now).map(({cat,plan:[[from]]}) => db.prepare(`UPDATE trips SET home_at=min(home_at,?) WHERE origin=? AND cat=? AND home_at>?
      AND EXISTS (SELECT 1 FROM desktops WHERE token_hash=? AND party=?)`).bind(from <= now ? now+15 : from,home,cat,now,key,party)),
  ]);
}

// Called with the key itself, by the app. `party` asks for outings of whoever
// feels like it, null calls them off, and without it the app just looks.
// Asking again keeps what was agreed and adds to the end. `soon` brings a cat
// right away if none is out. Apps up to 0.1.5 name one `cat` instead.
export async function visitHome({db,now,reply,key,cat,party,soon},path) {
  if (path === 'desktop/leave') {
    await db.prepare('DELETE FROM desktops WHERE token_hash=?').bind(key).run();
    return reply(200,{});
  }
  const row = await db.prepare(`UPDATE desktops SET seen=? WHERE token_hash=? AND ${live} RETURNING home`)
    .bind(now,key,now-pickup).first();
  if (!row) return reply(401,{error:'desktop'});
  const home = await db.prepare('SELECT revision,snapshot FROM owners WHERE id=?').bind(row.home).first();
  await markOpened(db,row.home,now);
  const cats = family(home.snapshot,party !== undefined);
  if (cat === null || party === null)
    await db.prepare('UPDATE desktops SET cat=NULL,plan=NULL,party=NULL,plan_until=NULL WHERE token_hash=?').bind(key).run();
  else if (party) await arrange(db,row.home,key,cats,soon,now);
  else if (cats.some(p => p.id === cat)) {
    const old = await db.prepare('SELECT cat,plan FROM desktops WHERE token_hash=?').bind(key).first();
    const agreed = old?.cat === cat ? JSON.parse(old.plan) : [];
    const out = agreed.some(([from,until]) => from <= now && now < until);
    const plan = extend(soon && !out ? [] : agreed,now);
    const start = plan[0][0] <= now ? now+15 : plan[0][0];
    await db.batch([
      // A cat has an arrangement with one desktop only.
      db.prepare(`UPDATE desktops SET cat=?,plan=?,party=NULL,plan_until=? WHERE token_hash=? AND plan IS ?
        AND NOT EXISTS (SELECT 1 FROM desktops d WHERE d.home=desktops.home AND d.token_hash<>desktops.token_hash
          AND d.plan_until>? AND (d.cat=? OR EXISTS (SELECT 1 FROM json_each(d.party) o
            WHERE json_extract(o.value,'$[0]')=? AND json_extract(o.value,'$[2]')>?)))`)
        .bind(cat,JSON.stringify(plan),plan.at(-1)[1],key,old?.plan ?? null,now,cat,cat,now),
      // A cat out visiting is called back in time, just as from the room.
      db.prepare(`UPDATE trips SET home_at=min(home_at,?) WHERE origin=? AND cat=? AND home_at>?
        AND EXISTS (SELECT 1 FROM desktops WHERE token_hash=? AND cat=trips.cat)`).bind(start,row.home,cat,now,key),
    ]);
  }
  const agreed = await db.prepare('SELECT cat,plan,party FROM desktops WHERE token_hash=? AND plan_until>?').bind(key,now).first();
  return reply(200,{now,revision:home.revision,cats,cat:agreed?.cat ?? null,
    plan:agreed?.plan ? JSON.parse(agreed.plan).filter(([,until]) => until > now) : [],
    party:agreed?.party ? byCat(JSON.parse(agreed.party),now) : []});
}
