import { fileURLToPath } from 'node:url';
import type { PaymentDatabase } from './models.js';
export const migrationOptions = {
  directory: fileURLToPath(new URL('../migrations/', import.meta.url)),
  tableName: 'knex_migrations',
  loadExtensions: ['.js'],
};
export async function migrate(sql: PaymentDatabase): Promise<string[]> {
  if (!sql.knex) throw Error('Payment migrations require the Knex PostgreSQL connection');
  const [, files] = await sql.knex.migrate.latest(migrationOptions);
  return files;
}
