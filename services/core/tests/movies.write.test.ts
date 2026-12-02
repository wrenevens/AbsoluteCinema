import express from 'express';
import request from 'supertest';
import { describe, expect, it, vi } from 'vitest';
import { ApiError, errorHandler } from '../src/http/errors.js';
import type { MovieRepository } from '../src/modules/movies/movie.repository.js';
import { createMoviesRouter } from '../src/modules/movies/movie.router.js';
import { movieResponseSchema } from '../src/modules/movies/movie.schemas.js';

vi.mock('../src/middleware/auth.js', () => ({
  authenticate: vi.fn<express.RequestHandler>((req, _res, next) => {
    next(
      req.get('Authorization') ? undefined : new ApiError(401, 'UNAUTHORIZED', 'Missing token.'),
    );
  }),
  authorize: vi.fn((permission: string): express.RequestHandler => {
    return (req, _res, next) => {
      const allowed = permission === 'movies:write' && req.get('Authorization') === 'Bearer admin';
      next(allowed ? undefined : new ApiError(403, 'FORBIDDEN', 'Permission denied.'));
    };
  }),
}));

const movieId = '00000000-0000-4000-8000-000000000030';
const genreId = '00000000-0000-4000-8000-000000000052';
const body = { title: 'Interstellar', durationMinutes: 169, genreIds: [genreId] };
const movie = {
  id: movieId,
  ...body,
  description: null,
  releaseDate: null,
  ageRating: null,
  director: null,
  actors: null,
  language: null,
  posterUrl: null,
  trailerUrl: null,
  createdAt: '2026-11-30T10:00:00.000Z',
};

function makeApp() {
  const create = vi.fn<MovieRepository['create']>().mockResolvedValue(movie);
  const update = vi.fn<MovieRepository['update']>().mockResolvedValue(movie);
  const remove = vi.fn<MovieRepository['delete']>().mockResolvedValue(true);
  const app = express();
  app.use(express.json());
  app.use(
    '/api/v1',
    createMoviesRouter({
      list: vi.fn(),
      suggest: vi.fn(),
      findById: vi.fn(),
      create,
      update,
      delete: remove,
    }),
  );
  app.use(errorHandler);
  return { app, create, update, remove };
}

describe('DELETE /api/v1/movies/:movieId', () => {
  const path = '/api/v1/movies/' + movieId;

  it('returns no content and deletes only the specified movie', async () => {
    const { app, remove } = makeApp();
    const result = await request(app).delete(path).set('Authorization', 'Bearer admin').expect(204);
    expect(result.text).toBe('');
    expect(remove).toHaveBeenCalledExactlyOnceWith(movieId);
  });

  it.each([
    [null, 401],
    ['Bearer customer', 403],
  ])('denies %s before accessing the repository', async (auth, status) => {
    const { app, remove } = makeApp();
    const call = request(app).delete(path);
    if (auth) call.set('Authorization', auth);
    await call.expect(status);
    expect(remove).not.toHaveBeenCalled();
  });

  it('validates the movie ID before accessing the repository', async () => {
    const { app, remove } = makeApp();
    const result = await request(app)
      .delete('/api/v1/movies/invalid-id')
      .set('Authorization', 'Bearer admin')
      .expect(400);
    expect(result.body.error.code).toBe('VALIDATION_ERROR');
    expect(remove).not.toHaveBeenCalled();
  });

  it('returns 404 if the movie is missing', async () => {
    const { app, remove } = makeApp();
    remove.mockResolvedValue(false);
    const result = await request(app).delete(path).set('Authorization', 'Bearer admin').expect(404);
    expect(result.body.error.code).toBe('RESOURCE_NOT_FOUND');
  });

  it('maps a PostgreSQL foreign-key conflict to RESOURCE_IN_USE', async () => {
    const { app, remove } = makeApp();
    remove.mockRejectedValue({ code: '23503' });
    const result = await request(app).delete(path).set('Authorization', 'Bearer admin').expect(409);
    expect(result.body.error.code).toBe('RESOURCE_IN_USE');
  });
});

describe('PATCH /api/v1/movies/:movieId', () => {
  const path = '/api/v1/movies/' + movieId;

  it.each([{ title: 'New title' }, { description: null, genreIds: [genreId] }, {}])(
    'passes only the supplied fields for %j',
    async (payload) => {
      const { app, update } = makeApp();
      const response = await request(app)
        .patch(path)
        .set('Authorization', 'Bearer admin')
        .send(payload)
        .expect(200);
      expect(movieResponseSchema.parse(response.body).data).toEqual(movie);
      expect(update).toHaveBeenCalledExactlyOnceWith(movieId, payload);
    },
  );

  it.each([
    [{ genreIds: [] }, 422, 'MOVIE_GENRE_REQUIRED'],
    [{ genreIds: null }, 400, 'VALIDATION_ERROR'],
    [{ title: null }, 400, 'VALIDATION_ERROR'],
    [{ durationMinutes: 0 }, 422, 'VALIDATION_ERROR'],
    [{ createdAt: movie.createdAt }, 400, 'VALIDATION_ERROR'],
  ] as const)('rejects invalid payload %j', async (payload, status, code) => {
    const { app, update } = makeApp();
    const response = await request(app)
      .patch(path)
      .set('Authorization', 'Bearer admin')
      .send(payload)
      .expect(status);
    expect(response.body.error.code).toBe(code);
    expect(update).not.toHaveBeenCalled();
  });

  it.each([
    [null, 401],
    ['Bearer customer', 403],
  ])('denies %s before accessing the repository', async (auth, status) => {
    const { app, update } = makeApp();
    const call = request(app).patch(path);
    if (auth) call.set('Authorization', auth);
    await call.send({}).expect(status);
    expect(update).not.toHaveBeenCalled();
  });

  it('rejects a missing body and an invalid ID', async () => {
    const { app, update } = makeApp();
    await request(app).patch(path).set('Authorization', 'Bearer admin').expect(400);
    await request(app)
      .patch('/api/v1/movies/invalid-id')
      .set('Authorization', 'Bearer admin')
      .send({})
      .expect(400);
    expect(update).not.toHaveBeenCalled();
  });

  it('returns 404 for a missing movie and maps unknown genres to 422', async () => {
    const { app, update } = makeApp();
    update.mockResolvedValueOnce(null);
    update.mockRejectedValueOnce(new ApiError(422, 'GENRE_NOT_FOUND', 'Unknown genre.'));
    const call = () =>
      request(app)
        .patch(path)
        .set('Authorization', 'Bearer admin')
        .send({ genreIds: [genreId] });
    expect((await call().expect(404)).body.error.code).toBe('RESOURCE_NOT_FOUND');
    expect((await call().expect(422)).body.error.code).toBe('GENRE_NOT_FOUND');
  });
});

describe('POST /api/v1/movies', () => {
  it('creates the full DTO and returns Location', async () => {
    const { app, create } = makeApp();
    const response = await request(app)
      .post('/api/v1/movies')
      .set('Authorization', 'Bearer admin')
      .send(body)
      .expect(201)
      .expect('Location', '/api/v1/movies/' + movieId);
    expect(movieResponseSchema.parse(response.body)).toEqual({
      success: true,
      data: movie,
      meta: null,
    });
    expect(create).toHaveBeenCalledExactlyOnceWith(body);
  });

  it.each([
    [null, 401, 'UNAUTHORIZED'],
    ['Bearer customer', 403, 'FORBIDDEN'],
  ])('denies %s before accessing the repository', async (auth, status, code) => {
    const { app, create } = makeApp();
    const call = request(app).post('/api/v1/movies');
    if (auth) call.set('Authorization', auth);
    expect((await call.send(body).expect(status)).body.error.code).toBe(code);
    expect(create).not.toHaveBeenCalled();
  });

  it.each([
    [{ ...body, genreIds: undefined }, 422, 'MOVIE_GENRE_REQUIRED'],
    [{ ...body, genreIds: [] }, 422, 'MOVIE_GENRE_REQUIRED'],
    [{ ...body, genreIds: null }, 400, 'VALIDATION_ERROR'],
    [{ ...body, durationMinutes: 0 }, 422, 'VALIDATION_ERROR'],
    [{ ...body, durationMinutes: -1 }, 422, 'VALIDATION_ERROR'],
    [{ ...body, durationMinutes: '169' }, 400, 'VALIDATION_ERROR'],
    [{ ...body, director: 'a'.repeat(101) }, 422, 'VALIDATION_ERROR'],
    [{ ...body, releaseDate: '2026-02-30' }, 422, 'VALIDATION_ERROR'],
    [{ ...body, title: 'bad\0text' }, 422, 'VALIDATION_ERROR'],
    [{ ...body, id: movieId }, 400, 'VALIDATION_ERROR'],
  ] as const)('validates %j before accessing the repository', async (payload, status, code) => {
    const { app, create } = makeApp();
    const response = await request(app)
      .post('/api/v1/movies')
      .set('Authorization', 'Bearer admin')
      .send(payload)
      .expect(status);
    expect(response.body.error.code).toBe(code);
    expect(create).not.toHaveBeenCalled();
  });

  it('forwards the domain error when a genre does not exist', async () => {
    const { app, create } = makeApp();
    create.mockRejectedValue(new ApiError(422, 'GENRE_NOT_FOUND', 'Unknown genre.'));
    const response = await request(app)
      .post('/api/v1/movies')
      .set('Authorization', 'Bearer admin')
      .send(body)
      .expect(422);
    expect(response.body.error.code).toBe('GENRE_NOT_FOUND');
  });
});
