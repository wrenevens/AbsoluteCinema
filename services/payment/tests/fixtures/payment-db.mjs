import { PGlite } from '@electric-sql/pglite';
import { readFile } from 'node:fs/promises';

export async function createPaymentDatabase() {
  const db = await PGlite.create();
  await db.exec(
    await readFile(new URL('../../sql/001_payment_service.sql', import.meta.url), 'utf8'),
  );
  return db;
}
export const databaseAdapter = (db) => ({
  unsafe: async (text, args) =>
    (args?.length ? await db.query(text, args) : (await db.exec(text)).at(-1)).rows,
  begin: (optionsOrCallback, callback) =>
    db.transaction((tx) => (callback ?? optionsOrCallback)(databaseAdapter(tx))),
});
