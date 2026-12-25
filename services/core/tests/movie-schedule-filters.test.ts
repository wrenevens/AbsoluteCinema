import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, expect, it } from 'vitest';
import { createMovieRepository } from '../src/modules/movies/movie.repository.js';
import { listMoviesQuerySchema } from '../src/modules/movies/movie.schemas.js';
import { createCoreDatabase } from './helpers/pglite.mjs';

let fixture: Awaited<ReturnType<typeof createCoreDatabase>>;
const cinemaId = randomUUID();
const auditoriumId = randomUUID();
const operatorId = randomUUID();
const offSchedule = randomUUID();
const matching = randomUUID();
const splitMatch = randomUUID();

beforeAll(async () => {
  fixture = await createCoreDatabase();
  const { db } = fixture;
  await db('core.cinemas').insert({ id: cinemaId, name: 'Rạp Kiểm thử' });
  await db('core.cinema_details').insert({
    cinema_id: cinemaId,
    address: 'Đường kiểm thử',
    city: 'Đà Nẵng',
  });
  await db('core.auditoriums').insert({
    id: auditoriumId,
    cinema_id: cinemaId,
    name: 'Phòng 1',
    width: 10,
    height: 5,
  });
  await db('core.users').insert({ id: operatorId });
  await db('core.movies').insert([
    { id: offSchedule, title: 'A' },
    { id: matching, title: 'B' },
    { id: splitMatch, title: 'C' },
  ]);
  await db('core.movie_details').insert(
    [offSchedule, matching, splitMatch].map((movieId) => ({
      movie_id: movieId,
      duration_minutes: 60,
    })),
  );
  await db('core.showtimes').insert(
    [
      [offSchedule, '2099-05-01T17:00:00Z', '2D', 'scheduled'],
      [matching, '2099-05-01T17:30:59Z', '2D', 'on_sale'],
      [matching, '2099-05-02T17:00:00Z', '2D', 'on_sale'],
      [splitMatch, '2099-05-01T19:00:00Z', '2D', 'on_sale'],
      [splitMatch, '2099-05-02T17:20:00Z', 'IMAX', 'on_sale'],
    ].map(([movieId, start, format, status]) => ({
      cinema_id: cinemaId,
      auditorium_id: auditoriumId,
      movie_id: movieId,
      created_by: operatorId,
      start_time: new Date(start),
      end_time: new Date(Date.parse(start) + 15 * 60_000),
      format,
      status,
    })),
  );
});

afterAll(async () => fixture?.close());

it('applies all schedule filters to the same public showtime before counting and paging movies', async () => {
  const movies = createMovieRepository(fixture.db);
  const filters = {
    cinemaId,
    city: 'Đà Nẵng',
    format: '2D',
    from: '2099-05-02',
    to: '2099-05-03',
    timeFrom: '00:00',
    timeTo: '00:30',
    sortBy: 'title',
    sortOrder: 'asc',
    limit: 1,
  };
  expect(await movies.list(listMoviesQuerySchema.parse(filters))).toMatchObject({
    items: [{ id: matching }],
    totalItems: 1,
  });
  expect(await movies.list(listMoviesQuerySchema.parse({ ...filters, page: 2 }))).toMatchObject({
    items: [],
    totalItems: 1,
  });
});

it('recommends recent high-scoring releases before older movies and upcoming releases', async () => {
  const { db } = fixture;
  const movies = createMovieRepository(db);
  const genreId = randomUUID();
  await db('core.genres').insert({ id: genreId, name: 'Recommendation fixture' });
  const { rows } = await db.raw(`select
    to_char((now() at time zone 'Asia/Ho_Chi_Minh')::date - 10, 'YYYY-MM-DD') as recent,
    to_char((now() at time zone 'Asia/Ho_Chi_Minh')::date - 181, 'YYYY-MM-DD') as older,
    to_char((now() at time zone 'Asia/Ho_Chi_Minh')::date + 1, 'YYYY-MM-DD') as upcoming`);
  const { recent, older, upcoming } = rows[0];
  const entries = [
    { title: 'Recent favorite', releaseDate: recent, score: 8.2 },
    { title: 'Recent good', releaseDate: recent, score: 7.5 },
    { title: 'Old favorite', releaseDate: older, score: 9.9 },
    { title: 'Recent low score', releaseDate: recent, score: 6.4 },
    { title: 'Unrated', releaseDate: recent, score: null },
    { title: 'Future movie', releaseDate: upcoming, score: 10 },
  ];
  for (const entry of entries) {
    await movies.create({ ...entry, durationMinutes: 90, genreIds: [genreId] });
  }
  const recommended = await movies.list(
    listMoviesQuerySchema.parse({ genreId, sortBy: 'recommended' }),
  );
  expect(recommended.items.map(({ title, score }) => ({ title, score }))).toEqual(
    entries.map(({ title, score }) => ({ title, score })),
  );
  const page = await movies.list(
    listMoviesQuerySchema.parse({ genreId, sortBy: 'recommended', page: 2, limit: 2 }),
  );
  expect(page.totalItems).toBe(6);
  expect(page.items.map(({ title }) => title)).toEqual(['Old favorite', 'Recent low score']);
  const sorted = await movies.list(listMoviesQuerySchema.parse({ genreId, sortBy: 'score' }));
  expect(sorted.items.map(({ score }) => score)).toEqual([10, 9.9, 8.2, 7.5, 6.4, null]);
  const released = await movies.list(
    listMoviesQuerySchema.parse({ genreId, sortBy: 'score', limit: 2 }),
    { from: recent, to: recent },
  );
  expect(released.totalItems).toBe(4);
  expect(released.items.map(({ title }) => title)).toEqual(['Recent favorite', 'Recent good']);
  const cleared = await movies.update(recommended.items[0].id, { score: null });
  expect(cleared?.score).toBeNull();
});
