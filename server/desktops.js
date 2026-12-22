import { markOpened } from './retention.js';

// The desktop app shows a cat from one home. Its key can read how the family
// looks and arrange outings for one cat. It cannot save, visit, open the journal or stand in for a browser.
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

function family(snapshot) {
  const h = JSON.parse(snapshot ?? 'null')?.household;
  // Saves from before adoption list cats that nobody has taken in yet.
  if (!h?.owned) return [];
  return h.order.map(id => {
    const {name,coat,temper,face,build,marking,collar,bell} = h.cats.find(p => p.id === id) ?? {};
    return {id,name,coat,temper,face,build,marking,collar,bell};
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

export async function desktopPlans(db,home,now) {
  const {results} = await db.prepare('SELECT cat,plan FROM desktops WHERE home=? AND cat IS NOT NULL AND plan_until>?')
    .bind(home,now).all();
  return results.map(({cat,plan}) => ({cat,plan:JSON.parse(plan).filter(([,until]) => until > now)}));
}

// Called with the key itself, by the app. `cat` is the ID of the cat to take
// out, null to call off its outings, or absent just to look. Asking again for
// the same cat keeps what was agreed and adds to the end. `soon` brings a cat
// that is at home between outings right away.
export async function visitHome({db,now,reply,key,cat,soon},path) {
  if (path === 'desktop/leave') {
    await db.prepare('DELETE FROM desktops WHERE token_hash=?').bind(key).run();
    return reply(200,{});
  }
  const row = await db.prepare(`UPDATE desktops SET seen=? WHERE token_hash=? AND ${live} RETURNING home`)
    .bind(now,key,now-pickup).first();
  if (!row) return reply(401,{error:'desktop'});
  const home = await db.prepare('SELECT revision,snapshot FROM owners WHERE id=?').bind(row.home).first();
  await markOpened(db,row.home,now);
  const cats = family(home.snapshot);
  if (cat === null) await db.prepare('UPDATE desktops SET cat=NULL,plan=NULL,plan_until=NULL WHERE token_hash=?').bind(key).run();
  else if (cats.some(p => p.id === cat)) {
    const old = await db.prepare('SELECT cat,plan FROM desktops WHERE token_hash=?').bind(key).first();
    const agreed = old?.cat === cat ? JSON.parse(old.plan) : [];
    const out = agreed.some(([from,until]) => from <= now && now < until);
    const plan = extend(soon && !out ? [] : agreed,now);
    const start = plan[0][0] <= now ? now+15 : plan[0][0];
    await db.batch([
      // A cat has an arrangement with one desktop only.
      db.prepare(`UPDATE desktops SET cat=?,plan=?,plan_until=? WHERE token_hash=? AND plan IS ?
        AND NOT EXISTS (SELECT 1 FROM desktops d WHERE d.home=desktops.home AND d.token_hash<>desktops.token_hash
          AND d.cat=? AND d.plan_until>?)`)
        .bind(cat,JSON.stringify(plan),plan.at(-1)[1],key,old?.plan ?? null,cat,now),
      // A cat out visiting is called back in time, just as from the room.
      db.prepare(`UPDATE trips SET home_at=min(home_at,?) WHERE origin=? AND cat=? AND home_at>?
        AND EXISTS (SELECT 1 FROM desktops WHERE token_hash=? AND cat=trips.cat)`).bind(start,row.home,cat,now,key),
    ]);
  }
  const agreed = await db.prepare('SELECT cat,plan FROM desktops WHERE token_hash=? AND plan_until>?').bind(key,now).first();
  return reply(200,{now,revision:home.revision,cats,cat:agreed?.cat ?? null,
    plan:agreed ? JSON.parse(agreed.plan).filter(([,until]) => until > now) : []});
}
