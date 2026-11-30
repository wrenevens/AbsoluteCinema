import knex, { type Knex } from 'knex';
import { config } from './config.js';

export const db: Knex = knex({
  client: 'pg',
  connection: config.db,
  pool: { min: 0, max: 10 },
});
