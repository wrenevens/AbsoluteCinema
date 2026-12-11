import knex from 'knex';
import config from '../knexfile.js';
import { populateDemoCatalog } from './demo-catalog.js';

const db = knex(config);
try {
  const { genresAdded, moviesAdded } = await populateDemoCatalog(db);
  console.log(`Added ${genresAdded} genres and ${moviesAdded} demo movies.`);
} finally {
  await db.destroy();
}
