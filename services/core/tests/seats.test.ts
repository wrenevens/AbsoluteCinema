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
import { createSeatsRouter } from '../src/modules/seats/seat.router.js';
import type { SeatRepository } from '../src/modules/seats/seat.repository.js';

function makeApp(repo: SeatRepository, auth: string | null = ADMIN_AUTH) {
  const app = express();
  app.use(express.json());
  app.use(defaultAuthHeader(auth));
  app.use((req, res, next) => {
    res.locals.requestId = 'req-test';
    next();
  });
  app.use('/api/v1', createSeatsRouter(repo, authenticate));
  app.use(errorHandler);
  return app;
}

const auditoriumId = '00000000-0000-4000-8000-000000000020';
const seatId = '00000000-0000-4000-8000-000000000030';

const sampleSeat = {
  id: seatId,
  auditoriumId,
  rowNo: 1,
  colNo: 1,
  type: 'regular' as const,
  createdAt: '2026-11-30T10:00:00.000Z',
};

const sampleLayout = {
  auditoriumId,
  width: 12,
  height: 8,
  seats: [sampleSeat],
};

function makeRepo(overrides: Partial<SeatRepository> = {}): SeatRepository {
  return {
    getAuditoriumGrid: vi.fn().mockResolvedValue({ id: auditoriumId, width: 12, height: 8 }),
    listByAuditorium: vi.fn().mockResolvedValue({ items: [sampleSeat], totalItems: 1 }),
    getLayout: vi.fn().mockResolvedValue(sampleLayout),
    replaceLayout: vi.fn().mockResolvedValue(sampleLayout),
    create: vi.fn().mockResolvedValue(sampleSeat),
    update: vi.fn().mockResolvedValue(sampleSeat),
    delete: vi.fn().mockResolvedValue(true),
    ...overrides,
  };
}

describe('GET /api/v1/auditoriums/:auditoriumId/seats', () => {
  it('returns paginated seats', async () => {
    const repo = makeRepo();
    const app = makeApp(repo);

    const res = await request(app).get(
      `/api/v1/auditoriums/${auditoriumId}/seats?page=1&limit=10&rowNo=1&colNo=1&type=regular&sortBy=rowNo&sortOrder=asc`,
    );

    expect(res.status).toBe(200);
    expect(res.body.data).toEqual([sampleSeat]);
    expect(res.body.meta.pagination).toEqual({
      page: 1,
      limit: 10,
      totalItems: 1,
      totalPages: 1,
    });
    expect(repo.listByAuditorium).toHaveBeenCalledWith(auditoriumId, {
      page: 1,
      limit: 10,
      rowNo: 1,
      colNo: 1,
      type: 'regular',
      sortBy: 'rowNo',
      sortOrder: 'asc',
    });
  });

  it('returns 404 when the auditorium is missing', async () => {
    const app = makeApp(makeRepo({ getAuditoriumGrid: vi.fn().mockResolvedValue(null) }));

    const res = await request(app).get(`/api/v1/auditoriums/${auditoriumId}/seats`);

    expect(res.status).toBe(404);
    expect(res.body.error.code).toBe('RESOURCE_NOT_FOUND');
  });

  it('rejects invalid query or uuid', async () => {
    const app = makeApp(makeRepo());

    expect(
      (await request(app).get(`/api/v1/auditoriums/${auditoriumId}/seats?type=gold`)).status,
    ).toBe(400);
    expect((await request(app).get('/api/v1/auditoriums/not-a-uuid/seats')).status).toBe(400);
  });
});

describe('GET /api/v1/auditoriums/:auditoriumId/seats/layout', () => {
  it('returns the complete layout', async () => {
    const app = makeApp(makeRepo());

    const res = await request(app).get(`/api/v1/auditoriums/${auditoriumId}/seats/layout`);

    expect(res.status).toBe(200);
    expect(res.body).toEqual({ success: true, data: sampleLayout, meta: null });
  });

  it('returns 404 when the auditorium is missing', async () => {
    const app = makeApp(makeRepo({ getLayout: vi.fn().mockResolvedValue(null) }));

    const res = await request(app).get(`/api/v1/auditoriums/${auditoriumId}/seats/layout`);

    expect(res.status).toBe(404);
    expect(res.body.error.code).toBe('RESOURCE_NOT_FOUND');
  });
});

describe('PUT /api/v1/auditoriums/:auditoriumId/seats/layout', () => {
  const body = {
    seats: [
      { rowNo: 1, colNo: 1, type: 'regular' },
      { rowNo: 1, colNo: 11, type: 'couple' },
    ],
  };

  it('replaces the whole layout', async () => {
    const repo = makeRepo();
    const app = makeApp(repo);

    const res = await request(app)
      .put(`/api/v1/auditoriums/${auditoriumId}/seats/layout`)
      .send(body);

    expect(res.status).toBe(200);
    expect(res.body.data).toEqual(sampleLayout);
    expect(repo.replaceLayout).toHaveBeenCalledWith(auditoriumId, body);
  });

  it('returns 404 when the auditorium is missing', async () => {
    const app = makeApp(makeRepo({ replaceLayout: vi.fn().mockResolvedValue(null) }));

    const res = await request(app)
      .put(`/api/v1/auditoriums/${auditoriumId}/seats/layout`)
      .send(body);

    expect(res.status).toBe(404);
    expect(res.body.error.code).toBe('RESOURCE_NOT_FOUND');
  });

  it('rejects duplicate coordinates before writing', async () => {
    const repo = makeRepo();
    const app = makeApp(repo);

    const res = await request(app)
      .put(`/api/v1/auditoriums/${auditoriumId}/seats/layout`)
      .send({
        seats: [
          { rowNo: 1, colNo: 1, type: 'regular' },
          { rowNo: 1, colNo: 1, type: 'vip' },
        ],
      });

    expect(res.status).toBe(422);
    expect(res.body.error.code).toBe('VALIDATION_ERROR');
    expect(res.body.error.details[0].field).toBe('seats');
    expect(repo.replaceLayout).not.toHaveBeenCalled();
  });

  it('rejects an empty layout', async () => {
    const app = makeApp(makeRepo());

    const res = await request(app)
      .put(`/api/v1/auditoriums/${auditoriumId}/seats/layout`)
      .send({ seats: [] });

    expect(res.status).toBe(422);
    expect(res.body.error.code).toBe('VALIDATION_ERROR');
  });

  it('maps overlap to 409 SEAT_OVERLAP', async () => {
    const repo = makeRepo({
      replaceLayout: vi.fn().mockRejectedValue({ code: '23P01' }),
    });
    const app = makeApp(repo);

    const res = await request(app)
      .put(`/api/v1/auditoriums/${auditoriumId}/seats/layout`)
      .send(body);

    expect(res.status).toBe(409);
    expect(res.body.error.code).toBe('SEAT_OVERLAP');
  });

  it('maps out-of-grid to 422 SEAT_OUT_OF_BOUNDS', async () => {
    const repo = makeRepo({
      replaceLayout: vi.fn().mockRejectedValue({ code: '23514' }),
    });
    const app = makeApp(repo);

    const res = await request(app)
      .put(`/api/v1/auditoriums/${auditoriumId}/seats/layout`)
      .send(body);

    expect(res.status).toBe(422);
    expect(res.body.error.code).toBe('SEAT_OUT_OF_BOUNDS');
  });
});

describe('POST /api/v1/auditoriums/:auditoriumId/seats', () => {
  it('creates a seat', async () => {
    const repo = makeRepo();
    const app = makeApp(repo);
    const body = { rowNo: 1, colNo: 1, type: 'regular' };

    const res = await request(app).post(`/api/v1/auditoriums/${auditoriumId}/seats`).send(body);

    expect(res.status).toBe(201);
    expect(res.headers.location).toBe(`/api/v1/seats/${seatId}`);
    expect(res.body).toEqual({ success: true, data: sampleSeat, meta: null });
    expect(repo.create).toHaveBeenCalledWith(auditoriumId, body);
  });

  it('returns 404 when the auditorium is missing', async () => {
    const app = makeApp(makeRepo({ getAuditoriumGrid: vi.fn().mockResolvedValue(null) }));

    const res = await request(app)
      .post(`/api/v1/auditoriums/${auditoriumId}/seats`)
      .send({ rowNo: 1, colNo: 1, type: 'regular' });

    expect(res.status).toBe(404);
    expect(res.body.error.code).toBe('RESOURCE_NOT_FOUND');
  });

  it('maps overlap constraint to 409 SEAT_OVERLAP', async () => {
    const repo = makeRepo({
      create: vi.fn().mockRejectedValue({ code: '23P01', constraint: 'ex_seats_no_overlap' }),
    });
    const app = makeApp(repo);

    const res = await request(app)
      .post(`/api/v1/auditoriums/${auditoriumId}/seats`)
      .send({ rowNo: 1, colNo: 1, type: 'regular' });

    expect(res.status).toBe(409);
    expect(res.body.error.code).toBe('SEAT_OVERLAP');
  });

  it('rejects coordinates outside 1-100', async () => {
    const app = makeApp(makeRepo());

    const res = await request(app)
      .post(`/api/v1/auditoriums/${auditoriumId}/seats`)
      .send({ rowNo: 0, colNo: 1, type: 'regular' });

    expect(res.status).toBe(422);
    expect(res.body.error.code).toBe('VALIDATION_ERROR');
  });
});

describe('PATCH /api/v1/seats/:seatId', () => {
  it('updates a seat', async () => {
    const repo = makeRepo({
      update: vi.fn().mockResolvedValue({ ...sampleSeat, type: 'vip' }),
    });
    const app = makeApp(repo);

    const res = await request(app).patch(`/api/v1/seats/${seatId}`).send({ type: 'vip' });

    expect(res.status).toBe(200);
    expect(res.body.data.type).toBe('vip');
    expect(repo.update).toHaveBeenCalledWith(seatId, { type: 'vip' });
  });

  it('returns 404 when missing', async () => {
    const app = makeApp(makeRepo({ update: vi.fn().mockResolvedValue(null) }));

    const res = await request(app).patch(`/api/v1/seats/${seatId}`).send({ type: 'vip' });

    expect(res.status).toBe(404);
    expect(res.body.error.code).toBe('RESOURCE_NOT_FOUND');
  });

  it('maps bounds trigger to 422 SEAT_OUT_OF_BOUNDS', async () => {
    const repo = makeRepo({ update: vi.fn().mockRejectedValue({ code: '23514' }) });
    const app = makeApp(repo);

    const res = await request(app).patch(`/api/v1/seats/${seatId}`).send({ rowNo: 99 });

    expect(res.status).toBe(422);
    expect(res.body.error.code).toBe('SEAT_OUT_OF_BOUNDS');
  });

  it('maps unique violation to 409 SEAT_OVERLAP', async () => {
    const repo = makeRepo({ update: vi.fn().mockRejectedValue({ code: '23505' }) });
    const app = makeApp(repo);

    const res = await request(app).patch(`/api/v1/seats/${seatId}`).send({ colNo: 2 });

    expect(res.status).toBe(409);
    expect(res.body.error.code).toBe('SEAT_OVERLAP');
  });

  it('rejects unknown fields', async () => {
    const app = makeApp(makeRepo());

    const res = await request(app).patch(`/api/v1/seats/${seatId}`).send({ extra: true });

    expect(res.status).toBe(422);
    expect(res.body.error.code).toBe('VALIDATION_ERROR');
  });
});

describe('DELETE /api/v1/seats/:seatId', () => {
  it('deletes a seat', async () => {
    const app = makeApp(makeRepo());

    const res = await request(app).delete(`/api/v1/seats/${seatId}`);

    expect(res.status).toBe(204);
    expect(res.text).toBe('');
  });

  it('returns 404 when missing', async () => {
    const app = makeApp(makeRepo({ delete: vi.fn().mockResolvedValue(false) }));

    const res = await request(app).delete(`/api/v1/seats/${seatId}`);

    expect(res.status).toBe(404);
    expect(res.body.error.code).toBe('RESOURCE_NOT_FOUND');
  });

  it('maps FK violation to 409 RESOURCE_IN_USE', async () => {
    const repo = makeRepo({ delete: vi.fn().mockRejectedValue({ code: '23503' }) });
    const app = makeApp(repo);

    const res = await request(app).delete(`/api/v1/seats/${seatId}`);

    expect(res.status).toBe(409);
    expect(res.body.error.code).toBe('RESOURCE_IN_USE');
  });
});

describe('seat layout manager cinema scope', () => {
  it('lets a manager replace a layout in their own cinema', async () => {
    const getCinemaIdByAuditorium = vi.fn().mockResolvedValue(CINEMA_A);
    const repo = makeRepo({ getCinemaIdByAuditorium });
    const res = await request(makeApp(repo, await bearer('manager', CINEMA_A)))
      .put(`/api/v1/auditoriums/${auditoriumId}/seats/layout`)
      .send({ seats: [{ rowNo: 1, colNo: 1, type: 'regular' }] });

    expect(res.status).toBe(200);
    expect(getCinemaIdByAuditorium).toHaveBeenCalledWith(auditoriumId);
  });

  it('conceals seats of another cinema from a manager with 404', async () => {
    const repo = makeRepo({ getCinemaIdBySeat: vi.fn().mockResolvedValue(CINEMA_B) });
    const res = await request(makeApp(repo, await bearer('manager', CINEMA_A)))
      .patch(`/api/v1/seats/${seatId}`)
      .send({ type: 'vip' });

    expect(res.status).toBe(404);
    expect(repo.update).not.toHaveBeenCalled();
  });

  it('blocks a manager from adding seats to another cinema', async () => {
    const repo = makeRepo({ getCinemaIdByAuditorium: vi.fn().mockResolvedValue(CINEMA_B) });
    const res = await request(makeApp(repo, await bearer('manager', CINEMA_A)))
      .post(`/api/v1/auditoriums/${auditoriumId}/seats`)
      .send({ rowNo: 1, colNo: 1, type: 'regular' });

    expect(res.status).toBe(404);
    expect(repo.create).not.toHaveBeenCalled();
  });

  it('rejects a malformed seat id before resolving scope', async () => {
    const getCinemaIdBySeat = vi.fn();
    const repo = makeRepo({ getCinemaIdBySeat });
    const res = await request(makeApp(repo, await bearer('manager', CINEMA_A))).delete(
      '/api/v1/seats/not-a-uuid',
    );

    expect(res.status).toBe(400);
    expect(getCinemaIdBySeat).not.toHaveBeenCalled();
  });

  it('does not look up scope for admins', async () => {
    const getCinemaIdBySeat = vi.fn();
    const repo = makeRepo({ getCinemaIdBySeat });
    const res = await request(makeApp(repo)).delete(`/api/v1/seats/${seatId}`);

    expect(res.status).toBe(204);
    expect(getCinemaIdBySeat).not.toHaveBeenCalled();
  });

  it('rejects customers with 403 and anonymous users with 401', async () => {
    const customer = await request(makeApp(makeRepo(), await bearer('customer'))).delete(
      `/api/v1/seats/${seatId}`,
    );
    const anonymous = await request(makeApp(makeRepo(), null)).delete(`/api/v1/seats/${seatId}`);

    expect(customer.status).toBe(403);
    expect(anonymous.status).toBe(401);
  });
});
