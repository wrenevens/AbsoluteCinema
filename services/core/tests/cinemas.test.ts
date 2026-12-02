import express from 'express';
import request from 'supertest';
import { describe, expect, it, vi } from 'vitest';
import { errorHandler } from '../src/http/errors.js';
import { ADMIN_AUTH, authenticate, bearer, defaultAuthHeader } from './helpers/auth.js';
import { createCinemasRouter } from '../src/modules/cinemas/cinema.router.js';
import type { CinemaRepository } from '../src/modules/cinemas/cinema.repository.js';

function makeApp(repo: CinemaRepository, auth: string | null = ADMIN_AUTH) {
  const app = express();
  app.use(express.json());
  app.use(defaultAuthHeader(auth));
  app.use((req, res, next) => {
    res.locals.requestId = 'req-test';
    next();
  });
  app.use('/api/v1', createCinemasRouter(repo, authenticate));
  app.use(errorHandler);
  return app;
}

const sampleCinema = {
  id: '00000000-0000-4000-8000-000000000010',
  name: 'Cinema Central',
  address: '123 Nguyen Hue',
  city: 'Ho Chi Minh City',
  phoneNumber: '028 3820 1234',
  createdAt: '2026-11-30T10:00:00.000Z',
};

function makeRepo(overrides: Partial<CinemaRepository> = {}): CinemaRepository {
  return {
    list: vi.fn().mockResolvedValue({ items: [sampleCinema], totalItems: 1 }),
    findById: vi.fn().mockResolvedValue(sampleCinema),
    create: vi.fn().mockResolvedValue(sampleCinema),
    update: vi.fn().mockResolvedValue(sampleCinema),
    delete: vi.fn().mockResolvedValue(true),
    ...overrides,
  };
}

describe('GET /api/v1/cinemas', () => {
  it('returns paginated cinemas', async () => {
    const repo = makeRepo();
    const app = makeApp(repo);

    const res = await request(app).get(
      '/api/v1/cinemas?page=2&limit=5&search=central&city=HCM&sortBy=name&sortOrder=asc',
    );

    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    expect(res.body.data).toEqual([sampleCinema]);
    expect(res.body.meta.pagination).toEqual({
      page: 2,
      limit: 5,
      totalItems: 1,
      totalPages: 1,
    });
    expect(repo.list).toHaveBeenCalledWith({
      page: 2,
      limit: 5,
      search: 'central',
      city: 'HCM',
      sortBy: 'name',
      sortOrder: 'asc',
    });
  });

  it('applies defaults', async () => {
    const repo = makeRepo();
    const app = makeApp(repo);

    await request(app).get('/api/v1/cinemas');

    expect(repo.list).toHaveBeenCalledWith({
      page: 1,
      limit: 20,
      search: undefined,
      city: undefined,
      sortBy: 'createdAt',
      sortOrder: 'desc',
    });
  });

  it('rejects invalid query params', async () => {
    const app = makeApp(makeRepo());

    const res = await request(app).get('/api/v1/cinemas?page=0&limit=101&sortBy=bad');

    expect(res.status).toBe(400);
    expect(res.body.success).toBe(false);
    expect(res.body.error.code).toBe('VALIDATION_ERROR');
    expect(res.body.meta.requestId).toBe('req-test');
  });
});

describe('GET /api/v1/cinemas/:cinemaId', () => {
  it('returns a cinema', async () => {
    const app = makeApp(makeRepo());

    const res = await request(app).get(`/api/v1/cinemas/${sampleCinema.id}`);

    expect(res.status).toBe(200);
    expect(res.body).toEqual({ success: true, data: sampleCinema, meta: null });
  });

  it('returns 404 when missing', async () => {
    const app = makeApp(makeRepo({ findById: vi.fn().mockResolvedValue(null) }));

    const res = await request(app).get(`/api/v1/cinemas/${sampleCinema.id}`);

    expect(res.status).toBe(404);
    expect(res.body.error.code).toBe('RESOURCE_NOT_FOUND');
  });

  it('returns 400 for invalid uuid', async () => {
    const app = makeApp(makeRepo());

    const res = await request(app).get('/api/v1/cinemas/not-a-uuid');

    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('VALIDATION_ERROR');
  });
});

describe('POST /api/v1/cinemas', () => {
  it('creates a cinema', async () => {
    const repo = makeRepo();
    const app = makeApp(repo);
    const body = {
      name: 'Cinema Central',
      address: '123 Nguyen Hue',
      city: 'Ho Chi Minh City',
      phoneNumber: '028 3820 1234',
    };

    const res = await request(app).post('/api/v1/cinemas').send(body);

    expect(res.status).toBe(201);
    expect(res.headers.location).toBe(`/api/v1/cinemas/${sampleCinema.id}`);
    expect(res.body).toEqual({ success: true, data: sampleCinema, meta: null });
    expect(repo.create).toHaveBeenCalledWith(body);
  });

  it('rejects missing required fields', async () => {
    const app = makeApp(makeRepo());

    const res = await request(app).post('/api/v1/cinemas').send({ name: 'Only name' });

    expect(res.status).toBe(422);
    expect(res.body.error.code).toBe('VALIDATION_ERROR');
  });

  it('rejects unknown fields', async () => {
    const app = makeApp(makeRepo());

    const res = await request(app)
      .post('/api/v1/cinemas')
      .send({ name: 'C', address: 'A', city: 'H', extra: true });

    expect(res.status).toBe(422);
    expect(res.body.error.code).toBe('VALIDATION_ERROR');
  });
});

describe('PATCH /api/v1/cinemas/:cinemaId', () => {
  it('updates a cinema', async () => {
    const repo = makeRepo({
      update: vi.fn().mockResolvedValue({ ...sampleCinema, city: 'Ha Noi' }),
    });
    const app = makeApp(repo);

    const res = await request(app)
      .patch(`/api/v1/cinemas/${sampleCinema.id}`)
      .send({ city: 'Ha Noi' });

    expect(res.status).toBe(200);
    expect(res.body.data.city).toBe('Ha Noi');
    expect(repo.update).toHaveBeenCalledWith(sampleCinema.id, { city: 'Ha Noi' });
  });

  it('allows clearing phoneNumber', async () => {
    const repo = makeRepo({
      update: vi.fn().mockResolvedValue({ ...sampleCinema, phoneNumber: null }),
    });
    const app = makeApp(repo);

    const res = await request(app)
      .patch(`/api/v1/cinemas/${sampleCinema.id}`)
      .send({ phoneNumber: null });

    expect(res.status).toBe(200);
    expect(repo.update).toHaveBeenCalledWith(sampleCinema.id, { phoneNumber: null });
  });

  it('returns 404 when missing', async () => {
    const app = makeApp(makeRepo({ update: vi.fn().mockResolvedValue(null) }));

    const res = await request(app)
      .patch(`/api/v1/cinemas/${sampleCinema.id}`)
      .send({ city: 'Ha Noi' });

    expect(res.status).toBe(404);
    expect(res.body.error.code).toBe('RESOURCE_NOT_FOUND');
  });

  it('rejects invalid body', async () => {
    const app = makeApp(makeRepo());

    const res = await request(app).patch(`/api/v1/cinemas/${sampleCinema.id}`).send({ name: '' });

    expect(res.status).toBe(422);
    expect(res.body.error.code).toBe('VALIDATION_ERROR');
  });
});

describe('DELETE /api/v1/cinemas/:cinemaId', () => {
  it('deletes a cinema', async () => {
    const app = makeApp(makeRepo());

    const res = await request(app).delete(`/api/v1/cinemas/${sampleCinema.id}`);

    expect(res.status).toBe(204);
    expect(res.text).toBe('');
  });

  it('returns 404 when missing', async () => {
    const app = makeApp(makeRepo({ delete: vi.fn().mockResolvedValue(false) }));

    const res = await request(app).delete(`/api/v1/cinemas/${sampleCinema.id}`);

    expect(res.status).toBe(404);
    expect(res.body.error.code).toBe('RESOURCE_NOT_FOUND');
  });

  it('maps FK violation to 409 RESOURCE_IN_USE', async () => {
    const repo = makeRepo({ delete: vi.fn().mockRejectedValue({ code: '23503' }) });
    const app = makeApp(repo);

    const res = await request(app).delete(`/api/v1/cinemas/${sampleCinema.id}`);

    expect(res.status).toBe(409);
    expect(res.body.error.code).toBe('RESOURCE_IN_USE');
  });

  it('returns 400 for invalid uuid', async () => {
    const app = makeApp(makeRepo());

    const res = await request(app).delete('/api/v1/cinemas/not-a-uuid');

    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('VALIDATION_ERROR');
  });
});

describe('cinema write authorization', () => {
  it('rejects anonymous writes with 401 UNAUTHORIZED', async () => {
    const repo = makeRepo();
    const res = await request(makeApp(repo, null))
      .post('/api/v1/cinemas')
      .send({ name: 'X', address: 'Y', city: 'Z' });

    expect(res.status).toBe(401);
    expect(res.body.error.code).toBe('UNAUTHORIZED');
    expect(repo.create).not.toHaveBeenCalled();
  });

  it('rejects a tampered token with 401', async () => {
    const [header, payload] = ADMIN_AUTH.slice('Bearer '.length).split('.');
    const forged = `Bearer ${header}.${payload}.invalidsignature`;
    const res = await request(makeApp(makeRepo(), forged)).delete(
      `/api/v1/cinemas/${sampleCinema.id}`,
    );

    expect(res.status).toBe(401);
  });

  it('rejects managers with 403 FORBIDDEN (admin only)', async () => {
    const repo = makeRepo();
    const res = await request(makeApp(repo, await bearer('manager')))
      .patch(`/api/v1/cinemas/${sampleCinema.id}`)
      .send({ name: 'Renamed' });

    expect(res.status).toBe(403);
    expect(res.body.error.code).toBe('FORBIDDEN');
    expect(repo.update).not.toHaveBeenCalled();
  });

  it('keeps reads public', async () => {
    const res = await request(makeApp(makeRepo(), null)).get('/api/v1/cinemas');
    expect(res.status).toBe(200);
  });
});
