import dotenv from 'dotenv';
import { fileURLToPath } from 'node:url';
dotenv.config({ path: new URL('../../.env', import.meta.url), quiet: true });
dotenv.config({ quiet: true });
const required = (name) => {
  if (!process.env[name]) throw Error('Missing ' + name);
  return process.env[name];
};
const ssl =
  process.env.DATABASE_SSL_MODE === 'disable' &&
  process.env.NODE_ENV !== 'production' &&
  process.env.PAY_LOCAL === 'true'
    ? false
    : { rejectUnauthorized: process.env.DATABASE_SSL_MODE === 'verify-full' };
const connection = process.env.DATABASE_URL
  ? { connectionString: process.env.DATABASE_URL, ssl, statement_timeout: 10000 }
  : {
      host: required('PAYMENT_DB_HOST'),
      port: Number(required('PAYMENT_DB_PORT')),
      user: required('PAYMENT_DB_USER'),
      password: required('PAYMENT_DB_PASSWORD'),
      database: required('PAYMENT_DB_NAME'),
      statement_timeout: 10000,
    };
if (process.env.DATABASE_URL) {
  const url = new URL(process.env.DATABASE_URL);
  if (/(?:^|\.)(?:supabase\.co|supabase\.com)$/.test(url.hostname))
    throw Error('Payment requires its separate PostgreSQL database');
}
export default {
  client: 'pg',
  connection,
  pool: { min: 0, max: 5 },
  migrations: {
    directory: fileURLToPath(new URL('./migrations/', import.meta.url)),
    tableName: 'knex_migrations',
    loadExtensions: ['.js'],
  },
  seeds: { directory: fileURLToPath(new URL('./seeds/', import.meta.url)) },
};
