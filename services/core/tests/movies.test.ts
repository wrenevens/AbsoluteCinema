import express from 'express';
import knex from 'knex';
import request from 'supertest';
import { describe, expect, it, vi } from 'vitest';
import { authenticate } from './helpers/auth.js';
import { errorHandler } from '../src/http/errors.js';
import {
  buildMovieListQueries,
  buildMovieSuggestionQuery,
  createMovieRepository,
  type MovieRepository,
} from '../src/modules/movies/movie.repository.js';
import { createMoviesRouter } from '../src/modules/movies/movie.router.js';
import {
  listMoviesQuerySchema,
  movieListResponseSchema,
  movieResponseSchema,
  movieSuggestionResponseSchema,
  type MovieDto,
  type MovieSuggestionDto,
} from '../src/modules/movies/movie.schemas.js';

const genreId = '00000000-0000-4000-8000-000000000052';
const movie: MovieDto = {
  id: '00000000-0000-4000-8000-000000000030',
  title: 'Interstellar',
  description: null,
  durationMinutes: 169,
  releaseDate: '2014-11-07',
  score: 8.7,
  ageRating: 'T13',
  director: 'Christopher Nolan',
  actors: null,
  language: 'English',
  posterUrl: null,
  trailerUrl: null,
  genreIds: [genreId],
  createdAt: '2026-11-30T10:00:00.000Z',
};
const suggestion: MovieSuggestionDto = {
  id: movie.id,
  title: movie.title,
  posterUrl: 'https://example.test/interstellar.jpg',
};

function makeApp(
  result: Awaited<ReturnType<MovieRepository['list']>> = {
    items: [movie],
    totalItems: 1,
  },
  suggestions = [suggestion],
) {
  const list = vi.fn<MovieRepository['list']>().mockResolvedValue(result);
  const suggest = vi.fn<MovieRepository['suggest']>().mockResolvedValue(suggestions);
  const findById = vi.fn<MovieRepository['findById']>().mockResolvedValue(movie);
  const app = express();
  app.use((_req, res, next) => {
    res.locals.requestId = 'req-movies';
    next();
  });
  const create = vi.fn<MovieRepository['create']>();
  const update = vi.fn<MovieRepository['update']>();
  app.use(
    '/api/v1',
    createMoviesRouter({ list, suggest, findById, create, update, delete: vi.fn() }, authenticate),
  );
  app.use(errorHandler);
  return { app, list, suggest, findById };
}

describe('GET /api/v1/movies', () => {
  it('returns the public Movie DTO and pagination with the agreed defaults', async () => {
    const { app, list } = makeApp();
    const response = await request(app).get('/api/v1/movies').expect(200);

    expect(list).toHaveBeenCalledWith({
      page: 1,
      limit: 20,
      sortBy: 'createdAt',
      sortOrder: 'desc',
    });
    expect(response.body).toEqual({
      success: true,
      data: [movie],
      meta: { pagination: { page: 1, limit: 20, totalItems: 1, totalPages: 1 } },
    });
    expect(movieListResponseSchema.safeParse(response.body).success).toBe(true);
  });

  it('passes search, genre, rating, sorting and pagination together', async () => {
    const { app, list } = makeApp({ items: [movie], totalItems: 5 });
    const response = await request(app)
      .get('/api/v1/movies')
      .query({
        search: '  InTeR  ',
        genreId,
        ageRating: 'T13',
        sortBy: 'releaseDate',
        sortOrder: 'asc',
        page: 3,
        limit: 2,
      })
      .expect(200);

    expect(list).toHaveBeenCalledWith({
      search: 'InTeR',
      genreId,
      ageRating: 'T13',
      sortBy: 'releaseDate',
      sortOrder: 'asc',
      page: 3,
      limit: 2,
    });
    expect(response.body.meta.pagination).toEqual({
      page: 3,
      limit: 2,
      totalItems: 5,
      totalPages: 3,
    });
  });

  it('returns HTTP 200 with an empty page when no movie matches', async () => {
    const { app } = makeApp({ items: [], totalItems: 0 });
    const response = await request(app).get('/api/v1/movies?search=unmatched').expect(200);
    expect(response.body).toEqual({
      success: true,
      data: [],
      meta: { pagination: { page: 1, limit: 20, totalItems: 0, totalPages: 0 } },
    });
  });

  it('retains the total when the requested page is past the end', async () => {
    const { app } = makeApp({ items: [], totalItems: 21 });
    const response = await request(app).get('/api/v1/movies?page=3').expect(200);
    expect(response.body).toEqual({
      success: true,
      data: [],
      meta: { pagination: { page: 3, limit: 20, totalItems: 21, totalPages: 2 } },
    });
  });

  it.each([
    ['page=0', 'page'],
    ['page=1.5', 'page'],
    ['page=1&page=2', 'page'],
    ['limit=101', 'limit'],
    ['limit=0', 'limit'],
    ['search=%20', 'search'],
    ['genreId=not-a-uuid', 'genreId'],
    ['ageRating=PG', 'ageRating'],
    ['sortBy=director', 'sortBy'],
    ['sortOrder=up', 'sortOrder'],
    ['status=now-showing', 'query'],
  ])('rejects invalid query %s before the repository is called', async (query, field) => {
    const { app, list } = makeApp();
    const response = await request(app)
      .get('/api/v1/movies?' + query)
      .expect(400);

    expect(response.body).toEqual({
      success: false,
      error: {
        code: 'VALIDATION_ERROR',
        message: 'Invalid request parameters.',
        details: [expect.objectContaining({ field })],
      },
      meta: { requestId: 'req-movies' },
    });
    expect(list).not.toHaveBeenCalled();
  });
});

describe('GET /api/v1/movies/suggest', () => {
  it('returns the public suggestion DTO without List pagination', async () => {
    const { app, list, suggest } = makeApp();
    const response = await request(app).get('/api/v1/movies/suggest?q=InTeR').expect(200);

    expect(suggest).toHaveBeenCalledWith('InTeR');
    expect(list).not.toHaveBeenCalled();
    expect(response.body).toEqual({ success: true, data: [suggestion], meta: null });
    expect(movieSuggestionResponseSchema.safeParse(response.body).success).toBe(true);
  });

  it.each([
    ['one character', 'i'],
    ['100 characters', 'x'.repeat(100)],
    ['100 Unicode code points', '🌟'.repeat(100)],
  ])('accepts %s', async (_label, q) => {
    const { app, suggest } = makeApp(undefined, []);
    await request(app).get('/api/v1/movies/suggest').query({ q }).expect(200);
    expect(suggest).toHaveBeenCalledWith(q);
  });

  it('returns the repository suggestion for a misspelled title', async () => {
    const { app, suggest } = makeApp();
    const response = await request(app).get('/api/v1/movies/suggest?q=inste').expect(200);

    expect(suggest).toHaveBeenCalledWith('inste');
    expect(response.body).toEqual({ success: true, data: [suggestion], meta: null });
  });

  it('returns HTTP 200 with empty data when neither search matches', async () => {
    const { app } = makeApp(undefined, []);
    const response = await request(app).get('/api/v1/movies/suggest?q=zqxv').expect(200);

    expect(response.body).toEqual({ success: true, data: [], meta: null });
  });

  it.each([
    ['', 'q'],
    ['?q=', 'q'],
    ['?q=%20', 'q'],
    ['?q=' + 'x'.repeat(101), 'q'],
    ['?q=in&q=sp', 'q'],
    ['?q=inter&limit=5', 'query'],
  ])('rejects an invalid Suggest query (%s)', async (query, field) => {
    const { app, suggest } = makeApp();
    const response = await request(app)
      .get('/api/v1/movies/suggest' + query)
      .expect(400);

    expect(response.body).toEqual({
      success: false,
      error: {
        code: 'VALIDATION_ERROR',
        message: 'Invalid request parameters.',
        details: [expect.objectContaining({ field })],
      },
      meta: { requestId: 'req-movies' },
    });
    expect(suggest).not.toHaveBeenCalled();
  });
});

describe('GET /api/v1/movies/:movieId', () => {
  it('returns the full public DTO including nulls and date-only values', async () => {
    const { app, findById } = makeApp();
    const response = await request(app).get(`/api/v1/movies/${movie.id}`).expect(200);
    expect(movieResponseSchema.parse(response.body)).toEqual({
      success: true,
      data: movie,
      meta: null,
    });
    expect(findById).toHaveBeenCalledExactlyOnceWith(movie.id);
  });

  it('responds with 400 for an invalid UUID before accessing the repository', async () => {
    const { app, findById } = makeApp();
    const response = await request(app).get('/api/v1/movies/not-a-uuid').expect(400);
    expect(response.body.error).toMatchObject({
      code: 'VALIDATION_ERROR',
      details: [{ field: 'movieId' }],
    });
    expect(findById).not.toHaveBeenCalled();
  });

  it('responds with 404 for a missing movie', async () => {
    const { app, findById } = makeApp();
    findById.mockResolvedValue(null);
    const response = await request(app).get(`/api/v1/movies/${movie.id}`).expect(404);
    expect(response.body.error.code).toBe('RESOURCE_NOT_FOUND');
  });

  it('routes suggest before the ID parameter', async () => {
    const { app, findById, suggest } = makeApp();
    await request(app).get('/api/v1/movies/suggest?q=inste').expect(200);
    expect(findById).not.toHaveBeenCalled();
    expect(suggest).toHaveBeenCalledExactlyOnceWith('inste');
  });
});

describe('Movie repository SQL', () => {
  it('returns an empty page for a substring PostgreSQL text cannot contain', async () => {
    const client = knex({ client: 'pg' });
    try {
      const query = listMoviesQuerySchema.parse({ search: '\0' });
      await expect(createMovieRepository(client).list(query)).resolves.toEqual({
        items: [],
        totalItems: 0,
      });
    } finally {
      await client.destroy();
    }
  });

  const db = knex({ client: 'pg' });

  it('binds the same filters for the count and page, escaping literal LIKE characters', () => {
    const search = '%_\\';
    const query = listMoviesQuerySchema.parse({ search, genreId, ageRating: 'T13' });
    const { count, items } = buildMovieListQueries(db, query);
    const countSql = count.toSQL();
    const itemsSql = items.toSQL();

    for (const { sql } of [countSql, itemsSql]) {
      expect(sql).toContain('lower(movie.title) like lower(?)');
      expect(sql).toContain('exists (select 1 from "core"."movie_genres" as "filter_genre"');
      expect(sql).toContain('"details"."age_rating" = ?');
      expect(sql).not.toContain(genreId);
    }
    const filters = ['%\\%\\_\\\\%', genreId, 'T13'];
    expect(itemsSql.bindings).toEqual(filters);
    expect(countSql.bindings.slice(0, filters.length)).toEqual(filters);
    expect(itemsSql.sql).toContain(') as genre_ids');
  });

  it.each([
    [{}, '"movie"."created_at" desc'],
    [{ sortBy: 'title', sortOrder: 'asc' }, '"movie"."title" asc'],
    [{ sortBy: 'releaseDate', sortOrder: 'desc' }, '"details"."release_date" desc'],
    [{ sortBy: 'score', sortOrder: 'desc' }, '"details"."score" desc'],
  ])('uses the allowlist and breaks ties by movie id for %j', (input, order) => {
    const { items } = buildMovieListQueries(db, listMoviesQuerySchema.parse(input));
    expect(items.toSQL().sql).toContain('order by ' + order + ' nulls last, "movie"."id" asc');
  });

  const selectSuggestions =
    'select "movie"."id", "movie"."title", "details"."poster_url" as "posterUrl" ' +
    'from "core"."movies" as "movie" left join "core"."movie_details" as "details" ' +
    'on "details"."movie_id" = "movie"."id" ';

  it.each([
    ['InTeR', 'InTeR%'],
    ['%_\\', '\\%\\_\\\\%'],
  ])('binds %s in the prefix and GIN-compatible fuzzy checks with stable ranking', (q, prefix) => {
    const { sql, bindings } = buildMovieSuggestionQuery(db, q).toSQL();

    expect(sql.replace(/\s+/g, ' ')).toBe(
      selectSuggestions +
        'where lower(movie.title) like lower(?) or lower(movie.title) %> lower(?) ' +
        'order by (lower(movie.title) = lower(?)) desc, (lower(movie.title) like lower(?)) desc, ' +
        'case when lower(movie.title) not like lower(?) then word_similarity(lower(?), lower(movie.title)) end desc nulls last, ' +
        'case when lower(movie.title) not like lower(?) then similarity(lower(?), lower(movie.title)) end desc nulls last, ' +
        'lower(movie.title) asc, "movie"."id" asc limit ?',
    );
    expect(bindings).toEqual([prefix, q, q, prefix, prefix, q, prefix, q, 10]);
  });

  it.each(['i', 'In', '🌟🌟'])('uses only prefix matching for a short query (%s)', (q) => {
    const { sql, bindings } = buildMovieSuggestionQuery(db, q).toSQL();

    expect(sql).toBe(
      selectSuggestions +
        'where lower(movie.title) like lower(?) ' +
        'order by (lower(movie.title) = lower(?)) desc, lower(movie.title) asc, "movie"."id" asc limit ?',
    );
    expect(bindings).toEqual([q + '%', q, 10]);
  });
});
