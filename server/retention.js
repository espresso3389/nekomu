const day = 86400;
// Two years with a leap day, and one more because `opened` is up to a day old.
const unused = 732 * day;
const most = 200;

// Called once a home has been shown to belong to whoever is asking.
export async function markOpened(db, owner, now) {
  await db.prepare('UPDATE owners SET opened=? WHERE id=? AND opened<?').bind(now,owner,now-day).run();
}

// Everything goes in one transaction. The homes leave last, so each statement
// picks the same ones, and a home opened a moment before is not among them.
// No ID is kept: a browser that still holds a copy may start over with it.
export async function deleteUnused(db, now) {
  const before = now-unused;
  const old = `SELECT id FROM owners WHERE opened<? AND created<? AND COALESCE(updated,0)<?
    ORDER BY opened,id LIMIT ${most}`;
  const on = query => db.prepare(query.replaceAll('OLD',old));
  const dates = [before,before,before];
  const results = await db.batch([
    // A browser that uses another home stays with that one. The cookies of the
    // rest expired long ago.
    on(`UPDATE devices SET owner=(SELECT home FROM device_homes WHERE device=token_hash AND home NOT IN (OLD) LIMIT 1)
      WHERE owner IN (OLD) AND EXISTS (SELECT 1 FROM device_homes WHERE device=token_hash AND home NOT IN (OLD))`)
      .bind(...dates,...dates,...dates),
    on('DELETE FROM devices WHERE owner IN (OLD)').bind(...dates),
    on('DELETE FROM previous_saves WHERE owner IN (OLD)').bind(...dates),
    on('DELETE FROM owners WHERE id IN (OLD) RETURNING id').bind(...dates),
    db.prepare('DELETE FROM deleted_homes WHERE at<?').bind(now-400*day),
  ]);
  return results[3].results.length;
}
