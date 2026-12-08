import knex from 'knex';
import config from '../knexfile.js';
import { seed } from '../seeds/01_foundation.js';

const db = knex(config);
try {
  await db.transaction(async (trx) => {
    await trx.raw('select pg_advisory_xact_lock(89411372)');
    const { rows } = await trx.raw(`
      SELECT EXISTS (SELECT 1 FROM core.users)
        OR EXISTS (SELECT 1 FROM core.cinemas)
        OR EXISTS (SELECT 1 FROM core.movies)
        OR EXISTS (SELECT 1 FROM core.genres)
        OR EXISTS (SELECT 1 FROM core.seat_prices)
        OR EXISTS (SELECT 1 FROM core.combos) AS populated
    `);
    if (rows[0].populated) {
      console.log('Core already contains data. Skipping local demo seed.');
      return;
    }
    await seed(trx);
    console.log('Local Core demo data loaded.');
  });
} finally {
  await db.destroy();
}
