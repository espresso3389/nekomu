import { readFileSync, readdirSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';

export function database(t, beforeMigration) {
  const sql = new DatabaseSync(':memory:');
  t.after(() => sql.close());
  const dir = new URL('../server/migrations/',import.meta.url);
  for (const file of readdirSync(dir).filter(s => s.endsWith('.sql')).sort()) {
    beforeMigration?.(file,sql);
    sql.exec(readFileSync(new URL(file,dir),'utf8'));
  }
  const db = {
    prepare(query) {
      const s = sql.prepare(query);
      return { bind: (...args) => ({
        first: () => s.get(...args) ?? null,
        run: () => ({meta:s.run(...args)}),
        all: () => ({results:s.all(...args)}),
      }) };
    },
    batch(statements) {
      sql.exec('BEGIN');
      try {
        const result = statements.map(s => s.all());
        sql.exec('COMMIT');
        return result;
      } catch (e) {
        sql.exec('ROLLBACK');
        throw e;
      }
    },
  };
  const allow = {limit: () => ({success:true})};
  const env = {DB:db,REGISTRATIONS:allow,REQUESTS:allow};
  return {sql,env};
}
