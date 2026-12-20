import { readFileSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';

export function database(t) {
  const sql = new DatabaseSync(':memory:');
  t.after(() => sql.close());
  sql.exec(readFileSync(new URL('../server/migrations/0001_homes.sql',import.meta.url),'utf8'));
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
