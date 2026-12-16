import { spawnSync } from 'node:child_process';
import knex from 'knex';
import config from '../knexfile.js';
import { populateDemoSales } from './demo-sales.js';

const localHosts = ['localhost', '127.0.0.1', '::1'];
if (process.env.NODE_ENV === 'production' || !localHosts.includes(config.connection.host)) {
  throw new Error('Demo seed requires a local Core database and a non-production environment.');
}

if (process.argv[2] !== 'sales') {
  for (const script of ['db:seed:local', 'db:seed:catalog', 'db:seed:schedule']) {
    const result = spawnSync('npm', ['run', script], { stdio: 'inherit' });
    if (result.error) throw result.error;
    if (result.status !== 0)
      throw new Error(`${script} failed (${result.signal ?? result.status}).`);
  }
}

const db = knex(config);
try {
  console.log(JSON.stringify(await populateDemoSales(db)));
} finally {
  await db.destroy();
}
