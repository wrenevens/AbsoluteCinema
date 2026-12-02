import knex, { type Knex } from 'knex';
import { config } from './config.js';

export const db: Knex = knex({
  client: 'pg',
  connection: { ...config.db, statement_timeout: 5000 },
  pool: { min: 0, max: 10 },
});
