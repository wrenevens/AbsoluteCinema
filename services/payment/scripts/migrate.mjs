import { config as dotenv } from 'dotenv';
import { connectDatabase } from '../src/database.mjs';
import { migrate } from '../src/migrate.mjs';
dotenv({ path: new URL('../../../.env', import.meta.url), quiet: true });
dotenv({ quiet: true });
if (!process.env.DATABASE_URL) throw Error('Missing DATABASE_URL');
const sql = connectDatabase({
  databaseUrl: process.env.DATABASE_URL,
  sslMode: process.env.DATABASE_SSL_MODE ?? 'require',
});
try {
  console.log(JSON.stringify({ applied: await migrate(sql) }));
} catch {
  console.error('Payment migration failed. Database credentials were not logged.');
  process.exitCode = 1;
} finally {
  await sql.end();
}
