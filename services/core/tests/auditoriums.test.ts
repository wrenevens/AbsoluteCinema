import express from 'express';
import request from 'supertest';
import { describe, expect, it, vi } from 'vitest';
import { errorHandler } from '../src/http/errors.js';
import {
  ADMIN_AUTH,
  authenticate,
  bearer,
  CINEMA_A,
  CINEMA_B,
  defaultAuthHeader,
} from './helpers/auth.js';
import { createAuditoriumsRouter } from '../src/modules/auditoriums/auditorium.router.js';
import type { AuditoriumRepository } from '../src/modules/auditoriums/auditorium.repository.js';

function makeApp(repo: AuditoriumRepository, auth: string | null = ADMIN_AUTH) {
  const app = express();
  app.use(express.json());
  app.use(defaultAuthHeader(auth));
  app.use((req, res, next) => {
    res.locals.requestId = 'req-test';
    next();
  });
  app.use('/api/v1', createAuditoriumsRouter(repo, authenticate));
  app.use(errorHandler);
  return app;
}

const cinemaId = '00000000-0000-4000-8000-000000000010';
const auditoriumId = '00000000-0000-4000-8000-000000000020';

const sampleAuditorium = {
  id: auditoriumId,
  cinemaId,
  name: 'Room 3',
  width: 12,
  height: 8,
  createdAt: '2026-11-30T10:00:00.000Z',
};

function makeRepo(overrides: Partial<AuditoriumRepository> = {}): AuditoriumRepository {
  return {
    cinemaExists: vi.fn().mockResolvedValue(true),
    listByCinema: vi.fn().mockResolvedValue({ items: [sampleAuditorium], totalItems: 1 }),
    findById: vi.fn().mockResolvedValue(sampleAuditorium),
    create: vi.fn().mockResolvedValue(sampleAuditorium),
    update: vi.fn().mockResolvedValue(sampleAuditorium),
    delete: vi.fn().mockResolvedValue(true),
    ...overrides,
  };
}

describe('GET /api/v1/cinemas/:cinemaId/auditoriums', () => {
  it('returns paginated auditoriums', async () => {
    const repo = makeRepo();
    const app = makeApp(repo);

    const res = await request(app).get(
      `/api/v1/cinemas/${cinemaId}/auditoriums?page=1&limit=10&sortBy=name&sortOrder=asc`,
    );

    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    expect(res.body.data).toEqual([sampleAuditorium]);
    expect(res.body.meta.pagination).toEqual({
      page: 1,
      limit: 10,
      totalItems: 1,
      totalPages: 1,
    });
    expect(repo.listByCinema).toHaveBeenCalledWith(cinemaId, {
      page: 1,
      limit: 10,
      sortBy: 'name',
      sortOrder: 'asc',
    });
  });

  it('returns 404 when the cinema is missing', async () => {
    const app = makeApp(makeRepo({ cinemaExists: vi.fn().mockResolvedValue(false) }));

    const res = await request(app).get(`/api/v1/cinemas/${cinemaId}/auditoriums`);

    expect(res.status).toBe(404);
    expect(res.body.error.code).toBe('RESOURCE_NOT_FOUND');
  });

  it('returns 400 for invalid query or uuid', async () => {
    const app = makeApp(makeRepo());

    expect((await request(app).get(`/api/v1/cinemas/${cinemaId}/auditoriums?limit=0`)).status).toBe(
      400,
    );
    expect((await request(app).get('/api/v1/cinemas/not-a-uuid/auditoriums')).status).toBe(400);
  });
});

describe('GET /api/v1/auditoriums/:auditoriumId', () => {
  it('returns an auditorium', async () => {
    const app = makeApp(makeRepo());

    const res = await request(app).get(`/api/v1/auditoriums/${auditoriumId}`);

    expect(res.status).toBe(200);
    expect(res.body).toEqual({ success: true, data: sampleAuditorium, meta: null });
  });

  it('returns 404 when missing', async () => {
    const app = makeApp(makeRepo({ findById: vi.fn().mockResolvedValue(null) }));

    const res = await request(app).get(`/api/v1/auditoriums/${auditoriumId}`);

    expect(res.status).toBe(404);
    expect(res.body.error.code).toBe('RESOURCE_NOT_FOUND');
  });

  it('returns 400 for invalid uuid', async () => {
    const app = makeApp(makeRepo());

    const res = await request(app).get('/api/v1/auditoriums/not-a-uuid');

    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('VALIDATION_ERROR');
  });
});

describe('POST /api/v1/cinemas/:cinemaId/auditoriums', () => {
  it('creates an auditorium', async () => {
    const repo = makeRepo();
    const app = makeApp(repo);
    const body = { name: 'Room 3', width: 12, height: 8 };

    const res = await request(app).post(`/api/v1/cinemas/${cinemaId}/auditoriums`).send(body);

    expect(res.status).toBe(201);
    expect(res.headers.location).toBe(`/api/v1/auditoriums/${auditoriumId}`);
    expect(res.body).toEqual({ success: true, data: sampleAuditorium, meta: null });
    expect(repo.create).toHaveBeenCalledWith(cinemaId, body);
  });

  it('returns 404 when the cinema is missing', async () => {
    const app = makeApp(makeRepo({ cinemaExists: vi.fn().mockResolvedValue(false) }));

    const res = await request(app)
      .post(`/api/v1/cinemas/${cinemaId}/auditoriums`)
      .send({ name: 'Room 3', width: 12, height: 8 });

    expect(res.status).toBe(404);
    expect(res.body.error.code).toBe('RESOURCE_NOT_FOUND');
  });

  it('rejects dimensions outside 1-100', async () => {
    const app = makeApp(makeRepo());

    const res = await request(app)
      .post(`/api/v1/cinemas/${cinemaId}/auditoriums`)
      .send({ name: 'Room 3', width: 0, height: 101 });

    expect(res.status).toBe(422);
    expect(res.body.error.code).toBe('VALIDATION_ERROR');
  });

  it('maps duplicate name to 409', async () => {
    const repo = makeRepo({ create: vi.fn().mockRejectedValue({ code: '23505' }) });
    const app = makeApp(repo);

    const res = await request(app)
      .post(`/api/v1/cinemas/${cinemaId}/auditoriums`)
      .send({ name: 'Room 3', width: 12, height: 8 });

    expect(res.status).toBe(409);
    expect(res.body.error.code).toBe('DUPLICATE_RESOURCE');
  });
});

describe('PATCH /api/v1/auditoriums/:auditoriumId', () => {
  it('updates an auditorium', async () => {
    const repo = makeRepo({
      update: vi.fn().mockResolvedValue({ ...sampleAuditorium, name: 'Room 4' }),
    });
    const app = makeApp(repo);

    const res = await request(app)
      .patch(`/api/v1/auditoriums/${auditoriumId}`)
      .send({ name: 'Room 4' });

    expect(res.status).toBe(200);
    expect(res.body.data.name).toBe('Room 4');
    expect(repo.update).toHaveBeenCalledWith(auditoriumId, { name: 'Room 4' });
  });

  it('returns 404 when missing', async () => {
    const app = makeApp(makeRepo({ update: vi.fn().mockResolvedValue(null) }));

    const res = await request(app)
      .patch(`/api/v1/auditoriums/${auditoriumId}`)
      .send({ name: 'Room 4' });

    expect(res.status).toBe(404);
    expect(res.body.error.code).toBe('RESOURCE_NOT_FOUND');
  });

  it('maps duplicate name to 409', async () => {
    const repo = makeRepo({ update: vi.fn().mockRejectedValue({ code: '23505' }) });
    const app = makeApp(repo);

    const res = await request(app)
      .patch(`/api/v1/auditoriums/${auditoriumId}`)
      .send({ name: 'Room 1' });

    expect(res.status).toBe(409);
    expect(res.body.error.code).toBe('DUPLICATE_RESOURCE');
  });

  it('maps resize trigger violation to 409 LAYOUT_CONFLICT', async () => {
    const repo = makeRepo({ update: vi.fn().mockRejectedValue({ code: '23514' }) });
    const app = makeApp(repo);

    const res = await request(app).patch(`/api/v1/auditoriums/${auditoriumId}`).send({ width: 5 });

    expect(res.status).toBe(409);
    expect(res.body.error.code).toBe('LAYOUT_CONFLICT');
  });

  it('rejects invalid body', async () => {
    const app = makeApp(makeRepo());

    const res = await request(app)
      .patch(`/api/v1/auditoriums/${auditoriumId}`)
      .send({ width: 'wide' });

    expect(res.status).toBe(422);
    expect(res.body.error.code).toBe('VALIDATION_ERROR');
  });
});

describe('DELETE /api/v1/auditoriums/:auditoriumId', () => {
  it('deletes an auditorium', async () => {
    const app = makeApp(makeRepo());

    const res = await request(app).delete(`/api/v1/auditoriums/${auditoriumId}`);

    expect(res.status).toBe(204);
    expect(res.text).toBe('');
  });

  it('returns 404 when missing', async () => {
    const app = makeApp(makeRepo({ delete: vi.fn().mockResolvedValue(false) }));

    const res = await request(app).delete(`/api/v1/auditoriums/${auditoriumId}`);

    expect(res.status).toBe(404);
    expect(res.body.error.code).toBe('RESOURCE_NOT_FOUND');
  });

  it('maps FK violation to 409 RESOURCE_IN_USE', async () => {
    const repo = makeRepo({ delete: vi.fn().mockRejectedValue({ code: '23503' }) });
    const app = makeApp(repo);

    const res = await request(app).delete(`/api/v1/auditoriums/${auditoriumId}`);

    expect(res.status).toBe(409);
    expect(res.body.error.code).toBe('RESOURCE_IN_USE');
  });
});

describe('auditorium manager cinema scope', () => {
  it('lets a manager create an auditorium in their own cinema', async () => {
    const repo = makeRepo();
    const res = await request(makeApp(repo, await bearer('manager', CINEMA_A)))
      .post(`/api/v1/cinemas/${CINEMA_A}/auditoriums`)
      .send({ name: 'Room 3', width: 12, height: 8 });

    expect(res.status).toBe(201);
  });

  it('conceals another cinema from a manager with 404', async () => {
    const repo = makeRepo();
    const res = await request(makeApp(repo, await bearer('manager', CINEMA_A)))
      .post(`/api/v1/cinemas/${CINEMA_B}/auditoriums`)
      .send({ name: 'Room 3', width: 12, height: 8 });

    expect(res.status).toBe(404);
    expect(res.body.error.code).toBe('RESOURCE_NOT_FOUND');
    expect(repo.create).not.toHaveBeenCalled();
  });

  it('resolves the owning cinema of an auditorium from the database', async () => {
    const getCinemaId = vi.fn().mockResolvedValue(CINEMA_A);
    const repo = makeRepo({ getCinemaId });
    const res = await request(makeApp(repo, await bearer('manager', CINEMA_A)))
      .patch(`/api/v1/auditoriums/${auditoriumId}`)
      .send({ name: 'Room 4' });

    expect(res.status).toBe(200);
    expect(getCinemaId).toHaveBeenCalledWith(auditoriumId);
  });

  it('blocks a manager from deleting an auditorium of another cinema', async () => {
    const repo = makeRepo({ getCinemaId: vi.fn().mockResolvedValue(CINEMA_B) });
    const res = await request(makeApp(repo, await bearer('manager', CINEMA_A))).delete(
      `/api/v1/auditoriums/${auditoriumId}`,
    );

    expect(res.status).toBe(404);
    expect(repo.delete).not.toHaveBeenCalled();
  });

  it('returns 404 to a manager for an auditorium that does not exist', async () => {
    const repo = makeRepo({ getCinemaId: vi.fn().mockResolvedValue(null) });
    const res = await request(makeApp(repo, await bearer('manager', CINEMA_A)))
      .patch(`/api/v1/auditoriums/${auditoriumId}`)
      .send({ name: 'Room 4' });

    expect(res.status).toBe(404);
  });

  it('rejects staff with 403', async () => {
    const repo = makeRepo();
    const res = await request(makeApp(repo, await bearer('staff', CINEMA_A)))
      .post(`/api/v1/cinemas/${CINEMA_A}/auditoriums`)
      .send({ name: 'Room 3', width: 12, height: 8 });

    expect(res.status).toBe(403);
  });

  it('rejects anonymous writes with 401', async () => {
    const res = await request(makeApp(makeRepo(), null)).delete(
      `/api/v1/auditoriums/${auditoriumId}`,
    );
    expect(res.status).toBe(401);
  });
});
