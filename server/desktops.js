// The desktop app shows a cat from one home. Its key can read how the family
// looks. It cannot save, visit, open the journal or stand in for a browser.
const isKey = s => typeof s === 'string' && /^[a-f0-9]{64}$/.test(s);
// An approval that no app picks up lapses.
const pickup = 600;
const most = 5;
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

// Called with the key itself, by the app.
export async function visitHome({db,now,reply,key},path) {
  if (path === 'desktop/leave') {
    await db.prepare('DELETE FROM desktops WHERE token_hash=?').bind(key).run();
    return reply(200,{});
  }
  const row = await db.prepare(`UPDATE desktops SET seen=? WHERE token_hash=? AND ${live} RETURNING home`)
    .bind(now,key,now-pickup).first();
  if (!row) return reply(401,{error:'desktop'});
  const home = await db.prepare('SELECT revision,snapshot FROM owners WHERE id=?').bind(row.home).first();
  return reply(200,{revision:home.revision,cats:family(home.snapshot)});
}
