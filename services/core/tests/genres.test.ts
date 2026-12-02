import express from 'express';
import request from 'supertest';
import { describe, expect, it, vi } from 'vitest';
import { errorHandler } from '../src/http/errors.js';
import { ADMIN_AUTH, authenticate, bearer, defaultAuthHeader } from './helpers/auth.js';
import { createGenresRouter } from '../src/modules/genres/genre.router.js';
import type { GenreRepository } from '../src/modules/genres/genre.repository.js';

function makeApp(repo: GenreRepository, auth: string | null = ADMIN_AUTH) {
  const app = express();
  app.use(express.json());
  app.use(defaultAuthHeader(auth));
  app.use((req, res, next) => {
    res.locals.requestId = 'req-test';
    next();
  });
  app.use('/api/v1', createGenresRouter(repo, authenticate));
  app.use(errorHandler);
  return app;
}

const sampleGenre = {
  id: '00000000-0000-4000-8000-000000000001',
  name: 'Action',
  createdAt: '2026-11-30T10:00:00.000Z',
};

function makeRepo(overrides: Partial<GenreRepository> = {}): GenreRepository {
  return {
    list: vi.fn().mockResolvedValue({ items: [sampleGenre], totalItems: 1 }),
    findById: vi.fn().mockResolvedValue(sampleGenre),
    create: vi.fn().mockResolvedValue(sampleGenre),
    update: vi.fn().mockResolvedValue(sampleGenre),
    delete: vi.fn().mockResolvedValue(true),
    ...overrides,
  };
}

describe('GET /api/v1/genres', () => {
  it('returns paginated genres', async () => {
    const repo = makeRepo();
    const app = makeApp(repo);

    const res = await request(app).get('/api/v1/genres?page=1&limit=10&sortBy=name&sortOrder=asc');

    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    expect(res.body.data).toEqual([sampleGenre]);
    expect(res.body.meta.pagination).toEqual({
      page: 1,
      limit: 10,
      totalItems: 1,
      totalPages: 1,
    });
    expect(repo.list).toHaveBeenCalledWith({
      page: 1,
      limit: 10,
      search: undefined,
      sortBy: 'name',
      sortOrder: 'asc',
    });
  });

  it('rejects invalid query params', async () => {
    const app = makeApp(makeRepo());

    const res = await request(app).get('/api/v1/genres?page=0&limit=101&sortBy=bad');

    expect(res.status).toBe(400);
    expect(res.body.success).toBe(false);
    expect(res.body.error.code).toBe('VALIDATION_ERROR');
    expect(res.body.meta.requestId).toBe('req-test');
  });
});

describe('GET /api/v1/genres/:genreId', () => {
  it('returns a genre', async () => {
    const app = makeApp(makeRepo());

    const res = await request(app).get(`/api/v1/genres/${sampleGenre.id}`);

    expect(res.status).toBe(200);
    expect(res.body).toEqual({ success: true, data: sampleGenre, meta: null });
  });

  it('returns 404 when missing', async () => {
    const app = makeApp(makeRepo({ findById: vi.fn().mockResolvedValue(null) }));

    const res = await request(app).get(`/api/v1/genres/${sampleGenre.id}`);

    expect(res.status).toBe(404);
    expect(res.body.error.code).toBe('RESOURCE_NOT_FOUND');
  });

  it('returns 400 for invalid uuid', async () => {
    const app = makeApp(makeRepo());

    const res = await request(app).get('/api/v1/genres/not-a-uuid');

    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('VALIDATION_ERROR');
  });
});

describe('POST /api/v1/genres', () => {
  it('creates a genre', async () => {
    const repo = makeRepo();
    const app = makeApp(repo);

    const res = await request(app).post('/api/v1/genres').send({ name: 'Action' });

    expect(res.status).toBe(201);
    expect(res.headers.location).toBe(`/api/v1/genres/${sampleGenre.id}`);
    expect(res.body).toEqual({ success: true, data: sampleGenre, meta: null });
    expect(repo.create).toHaveBeenCalledWith({ name: 'Action' });
  });

  it('rejects invalid body', async () => {
    const app = makeApp(makeRepo());

    const res = await request(app).post('/api/v1/genres').send({ name: '' });

    expect(res.status).toBe(422);
    expect(res.body.error.code).toBe('VALIDATION_ERROR');
    expect(res.body.error.details[0].field).toBe('name');
  });

  it('rejects unknown fields', async () => {
    const app = makeApp(makeRepo());

    const res = await request(app).post('/api/v1/genres').send({ name: 'Action', extra: true });

    expect(res.status).toBe(422);
    expect(res.body.error.code).toBe('VALIDATION_ERROR');
  });

  it('maps duplicate name to 409', async () => {
    const repo = makeRepo({
      create: vi.fn().mockRejectedValue({ code: '23505' }),
    });
    const app = makeApp(repo);

    const res = await request(app).post('/api/v1/genres').send({ name: 'Action' });

    expect(res.status).toBe(409);
    expect(res.body.error.code).toBe('DUPLICATE_RESOURCE');
  });
});

describe('PATCH /api/v1/genres/:genreId', () => {
  it('updates a genre', async () => {
    const repo = makeRepo({
      update: vi.fn().mockResolvedValue({ ...sampleGenre, name: 'Adventure' }),
    });
    const app = makeApp(repo);

    const res = await request(app)
      .patch(`/api/v1/genres/${sampleGenre.id}`)
      .send({ name: 'Adventure' });

    expect(res.status).toBe(200);
    expect(res.body.data.name).toBe('Adventure');
    expect(repo.update).toHaveBeenCalledWith(sampleGenre.id, { name: 'Adventure' });
  });

  it('returns 404 when missing', async () => {
    const app = makeApp(makeRepo({ update: vi.fn().mockResolvedValue(null) }));

    const res = await request(app)
      .patch(`/api/v1/genres/${sampleGenre.id}`)
      .send({ name: 'Adventure' });

    expect(res.status).toBe(404);
    expect(res.body.error.code).toBe('RESOURCE_NOT_FOUND');
  });

  it('maps duplicate name to 409', async () => {
    const repo = makeRepo({ update: vi.fn().mockRejectedValue({ code: '23505' }) });
    const app = makeApp(repo);

    const res = await request(app)
      .patch(`/api/v1/genres/${sampleGenre.id}`)
      .send({ name: 'Action' });

    expect(res.status).toBe(409);
    expect(res.body.error.code).toBe('DUPLICATE_RESOURCE');
  });
});

describe('DELETE /api/v1/genres/:genreId', () => {
  it('deletes a genre', async () => {
    const app = makeApp(makeRepo());

    const res = await request(app).delete(`/api/v1/genres/${sampleGenre.id}`);

    expect(res.status).toBe(204);
    expect(res.text).toBe('');
  });

  it('returns 404 when missing', async () => {
    const app = makeApp(makeRepo({ delete: vi.fn().mockResolvedValue(false) }));

    const res = await request(app).delete(`/api/v1/genres/${sampleGenre.id}`);

    expect(res.status).toBe(404);
    expect(res.body.error.code).toBe('RESOURCE_NOT_FOUND');
  });

  it('maps FK violation to 409 RESOURCE_IN_USE', async () => {
    const repo = makeRepo({ delete: vi.fn().mockRejectedValue({ code: '23503' }) });
    const app = makeApp(repo);

    const res = await request(app).delete(`/api/v1/genres/${sampleGenre.id}`);

    expect(res.status).toBe(409);
    expect(res.body.error.code).toBe('RESOURCE_IN_USE');
  });
});

describe('genre write authorization', () => {
  it('rejects anonymous writes with 401', async () => {
    const repo = makeRepo();
    const res = await request(makeApp(repo, null)).post('/api/v1/genres').send({ name: 'Action' });

    expect(res.status).toBe(401);
    expect(repo.create).not.toHaveBeenCalled();
  });

  it('rejects customers with 403', async () => {
    const repo = makeRepo();
    const res = await request(makeApp(repo, await bearer('customer'))).delete(
      `/api/v1/genres/${sampleGenre.id}`,
    );

    expect(res.status).toBe(403);
    expect(repo.delete).not.toHaveBeenCalled();
  });
});
