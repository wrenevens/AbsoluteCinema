import knex from 'knex';
import { PGlite } from '@electric-sql/pglite';
import { btree_gist } from '@electric-sql/pglite/contrib/btree_gist';
import { pg_trgm } from '@electric-sql/pglite/contrib/pg_trgm';
import { readdir } from 'node:fs/promises';
import { URL } from 'node:url';

// Runs the production Knex SQL and constraints against PostgreSQL WASM.
// A single connection preserves transaction and savepoint semantics.
export async function createCoreDatabase() {
  const postgres = await PGlite.create({ extensions: { btree_gist, pg_trgm } });
  await postgres.exec('create extension if not exists pg_trgm;');
  const db = knex({ client: 'pg', connection: {}, pool: { min: 0, max: 1 } });
  async function execute(sql, bindings) {
    const result = bindings?.length
      ? await postgres.query(sql, bindings)
      : (await postgres.exec(sql)).at(-1);
    return {
      rows: result?.rows ?? [],
      rowCount: result?.affectedRows ?? 0,
      command: sql.trim().split(/\s+/)[0].toUpperCase(),
    };
  }
  db.client.acquireRawConnection = async () => ({
    query(config, callback) {
      execute(config.text, config.values).then((result) => callback(null, result), callback);
    },
  });
  db.client.destroyRawConnection = async () => {};
  db.client.validateConnection = () => true;
  db.client._query = async (_connection, obj) => {
    obj.response = await execute(obj.sql, obj.bindings);
    return obj;
  };
  const folder = new URL('../../migrations/', import.meta.url);
  for (const file of (await readdir(folder)).filter((name) => name.endsWith('.js')).sort())
    await (await import(new URL(file, folder).href)).up(db);
  return {
    db,
    postgres,
    async close() {
      await db.destroy();
      await postgres.close();
    },
  };
}
