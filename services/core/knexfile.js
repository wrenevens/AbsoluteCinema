import dotenv from 'dotenv';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

// Knex CLI runs from services/core; load the repository root .env explicitly.
const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
dotenv.config({ path: path.join(repoRoot, '.env') });

function required(name) {
  const value = process.env[name];
  if (!value) throw new Error(`Missing ${name}. Copy .env.example to .env first.`);
  return value;
}

export default {
  client: 'pg',
  connection: {
    host: required('CORE_DB_HOST'),
    port: Number(required('CORE_DB_PORT')),
    user: required('CORE_DB_USER'),
    password: required('CORE_DB_PASSWORD'),
    database: required('CORE_DB_NAME'),
  },
  pool: { min: 0, max: 10 },
  migrations: {
    directory: './migrations',
    tableName: 'knex_migrations',
  },
  seeds: { directory: './seeds' },
};
