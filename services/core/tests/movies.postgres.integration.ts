import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { config } from '../src/config.js';
import { db } from '../src/db.js';
import { createMovieRepository } from '../src/modules/movies/movie.repository.js';
import { movieResponseSchema } from '../src/modules/movies/movie.schemas.js';

// Run explicitly against a developer's migrated local Core database.
const loopback = ['127.0.0.1', 'localhost', '::1'];
assert(config.env === 'development' && loopback.includes(config.db.host));
assert.equal(config.db.database, 'cinema_core_db');

const fixtureTag = 'Movie Catalog integration ' + randomUUID();
const genreA = randomUUID();
const genreB = randomUUID();
const genreMissing = randomUUID();
const rollBackFixture = new Error('Roll back fixture');

try {
  await assert.rejects(
    db.transaction(async (trx) => {
      const repo = createMovieRepository(trx);
      await trx('core.genres').insert([
        { id: genreA, name: genreA },
        { id: genreB, name: genreB },
      ]);
      const body = {
        title: fixtureTag,
        durationMinutes: 120,
        releaseDate: '2024-02-29',
        genreIds: [genreA, genreA.toUpperCase(), genreB],
      };
      const movie = await repo.create(body);
      assert.deepEqual(movie.genreIds, [genreA, genreB].sort());
      assert.equal(movie.releaseDate, body.releaseDate);
      assert.equal(movie.description, null);
      movieResponseSchema.parse({ success: true, data: movie, meta: null });
      assert.deepEqual(await repo.findById(movie.id), movie);
      assert.equal(await repo.findById(randomUUID()), null);
      assert.deepEqual((await repo.suggest(movie.title))[0], {
        id: movie.id,
        title: movie.title,
        posterUrl: null,
      });

      await assert.rejects(
        repo.create({ ...body, title: fixtureTag + ' missing genre', genreIds: [genreMissing] }),
        { code: 'GENRE_NOT_FOUND' },
      );
      const rejectedTitle = fixtureTag + ' invalid details';
      // Hit the real database constraint after the movie row has been inserted.
      await assert.rejects(repo.create({ ...body, title: rejectedTitle, durationMinutes: 0 }), {
        code: '23514',
      });
      const leaked = await trx('core.movies')
        .whereIn('title', [rejectedTitle, fixtureTag + ' missing genre'])
        .first('id');
      assert.equal(leaked, undefined);
      console.log(
        'PASS PostgreSQL Detail, Create, case-insensitive UUID deduplication and rollback',
      );

      const newTitle = fixtureTag + ' updated';
      const posterUrl = 'https://example.test/movie.jpg';
      const changed = await repo.update(movie.id, {
        title: newTitle,
        director: 'Fixture director',
        genreIds: [genreB],
        posterUrl,
      });
      assert.deepEqual(changed, {
        ...movie,
        title: newTitle,
        director: 'Fixture director',
        genreIds: [genreB],
        posterUrl,
      });
      assert.deepEqual((await repo.suggest(newTitle))[0], {
        id: movie.id,
        title: newTitle,
        posterUrl,
      });
      assert.deepEqual(await repo.update(movie.id, {}), changed);
      assert.equal(await repo.update(randomUUID(), {}), null);
      const cleared = await repo.update(movie.id, { director: null, releaseDate: null });
      assert.deepEqual(cleared, { ...changed, director: null, releaseDate: null });
      await assert.rejects(
        repo.update(movie.id, { title: fixtureTag + ' unknown genre', genreIds: [genreMissing] }),
        { code: 'GENRE_NOT_FOUND' },
      );
      // The check fails after title and genre links were changed inside the savepoint.
      await assert.rejects(
        repo.update(movie.id, { title: 'Rejected update', genreIds: [genreA], durationMinutes: 0 }),
        { code: '23514' },
      );
      assert.deepEqual(await repo.findById(movie.id), cleared);
      console.log('PASS PostgreSQL PATCH partial update, null, genre replacement and rollback');

      // A real genre foreign key still protects the fixture while the movie links it.
      await assert.rejects(
        trx.transaction(async (savepoint) => savepoint('core.genres').where('id', genreB).delete()),
        { code: '23503' },
      );
      assert.equal(await repo.delete(movie.id), true);
      assert.equal(await repo.delete(movie.id), false);
      assert.equal(await trx('core.movie_details').where('movie_id', movie.id).first(), undefined);
      assert.equal(await trx('core.movie_genres').where('movie_id', movie.id).first(), undefined);
      assert.equal((await trx('core.genres').where('id', genreB).first('id'))?.id, genreB);
      console.log('PASS PostgreSQL DELETE cascade, genre integrity and not found');

      throw rollBackFixture;
    }),
    (error) => error === rollBackFixture,
  );
  assert.equal(
    await db('core.movies')
      .where('title', 'like', fixtureTag + '%')
      .first('id'),
    undefined,
  );
  assert.equal(await db('core.genres').whereIn('id', [genreA, genreB]).first('id'), undefined);
  console.log('PASS outer rollback left no movie or genre fixture');
} finally {
  await db.destroy();
}
