import express from 'express';
import request from 'supertest';
import { describe, expect, it, vi } from 'vitest';
import { errorHandler } from '../src/http/errors.js';
import { ADMIN_AUTH, authenticate, bearer, defaultAuthHeader } from './helpers/auth.js';
import { createSeatPricesRouter } from '../src/modules/seat-prices/seat-price.router.js';
import type { SeatPriceRepository } from '../src/modules/seat-prices/seat-price.repository.js';

function makeApp(repo: SeatPriceRepository, auth: string | null = ADMIN_AUTH) {
  const app = express();
  app.use(express.json());
  app.use(defaultAuthHeader(auth));
  app.use((req, res, next) => {
    res.locals.requestId = 'req-test';
    next();
  });
  app.use('/api/v1', createSeatPricesRouter(repo, authenticate));
  app.use(errorHandler);
  return app;
}

const samplePrices = [
  { format: '2D' as const, seatType: 'couple' as const, price: 120000 },
  { format: '2D' as const, seatType: 'regular' as const, price: 70000 },
  { format: '2D' as const, seatType: 'vip' as const, price: 95000 },
];

function makeRepo(overrides: Partial<SeatPriceRepository> = {}): SeatPriceRepository {
  return {
    list: vi.fn().mockResolvedValue(samplePrices),
    findByFormatAndType: vi.fn().mockResolvedValue(samplePrices[1]),
    upsert: vi.fn().mockResolvedValue(samplePrices[1]),
    ...overrides,
  };
}

describe('GET /api/v1/seat-prices', () => {
  it('returns all seat prices', async () => {
    const repo = makeRepo();
    const app = makeApp(repo);

    const res = await request(app).get('/api/v1/seat-prices');

    expect(res.status).toBe(200);
    expect(res.body).toEqual({ success: true, data: samplePrices, meta: null });
    expect(repo.list).toHaveBeenCalledOnce();
  });

  it('returns a generic error when the price catalog is unavailable', async () => {
    const repo = makeRepo({
      list: vi.fn().mockRejectedValue(new Error('private database detail')),
    });
    const response = await request(makeApp(repo, null)).get('/api/v1/seat-prices').expect(500);
    expect(response.body).toEqual({
      success: false,
      error: { code: 'INTERNAL_ERROR', message: 'Unexpected server error.', details: null },
      meta: { requestId: 'req-test' },
    });
  });
});

describe('GET /api/v1/seat-prices/:format/:seatType', () => {
  it('returns a single seat price', async () => {
    const app = makeApp(makeRepo());

    const res = await request(app).get('/api/v1/seat-prices/2D/regular');

    expect(res.status).toBe(200);
    expect(res.body).toEqual({ success: true, data: samplePrices[1], meta: null });
  });

  it('returns 404 when the seat price does not exist', async () => {
    const app = makeApp(makeRepo({ findByFormatAndType: vi.fn().mockResolvedValue(null) }));

    const res = await request(app).get('/api/v1/seat-prices/IMAX/vip');

    expect(res.status).toBe(404);
    expect(res.body.error.code).toBe('RESOURCE_NOT_FOUND');
  });

  it('returns 400 for an unknown seat type', async () => {
    const app = makeApp(makeRepo());

    const res = await request(app).get('/api/v1/seat-prices/2D/gold');

    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('VALIDATION_ERROR');
  });

  it('returns 400 for an unknown format', async () => {
    const app = makeApp(makeRepo());

    const res = await request(app).get('/api/v1/seat-prices/4DX/regular');

    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('VALIDATION_ERROR');
  });
});

describe('PUT /api/v1/seat-prices/:format/:seatType', () => {
  it('updates a seat price', async () => {
    const repo = makeRepo({
      upsert: vi.fn().mockResolvedValue({ format: '2D', seatType: 'regular', price: 80000 }),
    });
    const app = makeApp(repo);

    const res = await request(app).put('/api/v1/seat-prices/2D/regular').send({ price: 80000 });

    expect(res.status).toBe(200);
    expect(res.body.data).toEqual({ format: '2D', seatType: 'regular', price: 80000 });
    expect(repo.upsert).toHaveBeenCalledWith('2D', 'regular', 80000);
  });

  it('allows a zero price', async () => {
    const repo = makeRepo({
      upsert: vi.fn().mockResolvedValue({ format: '2D', seatType: 'regular', price: 0 }),
    });
    const app = makeApp(repo);

    const res = await request(app).put('/api/v1/seat-prices/2D/regular').send({ price: 0 });

    expect(res.status).toBe(200);
    expect(repo.upsert).toHaveBeenCalledWith('2D', 'regular', 0);
  });

  it('rejects a negative price', async () => {
    const app = makeApp(makeRepo());

    const res = await request(app).put('/api/v1/seat-prices/2D/regular').send({ price: -1 });

    expect(res.status).toBe(422);
    expect(res.body.error.code).toBe('VALIDATION_ERROR');
  });

  it('rejects a non-integer price', async () => {
    const app = makeApp(makeRepo());

    const res = await request(app).put('/api/v1/seat-prices/2D/regular').send({ price: 1.5 });

    expect(res.status).toBe(422);
    expect(res.body.error.code).toBe('VALIDATION_ERROR');
  });

  it('rejects unknown fields', async () => {
    const app = makeApp(makeRepo());

    const res = await request(app)
      .put('/api/v1/seat-prices/2D/regular')
      .send({ price: 70000, currency: 'VND' });

    expect(res.status).toBe(422);
    expect(res.body.error.code).toBe('VALIDATION_ERROR');
  });

  it('returns 400 for an unknown format', async () => {
    const app = makeApp(makeRepo());

    const res = await request(app).put('/api/v1/seat-prices/4DX/regular').send({ price: 70000 });

    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('VALIDATION_ERROR');
  });
});

describe('seat price write authorization', () => {
  it('rejects anonymous writes with 401', async () => {
    const res = await request(makeApp(makeRepo(), null))
      .put('/api/v1/seat-prices/2D/regular')
      .send({ price: 80000 });
    expect(res.status).toBe(401);
  });

  it('rejects staff and managers with 403', async () => {
    for (const role of ['staff', 'manager'] as const) {
      const repo = makeRepo();
      const res = await request(makeApp(repo, await bearer(role)))
        .put('/api/v1/seat-prices/2D/regular')
        .send({ price: 80000 });
      expect(res.status).toBe(403);
      expect(repo.upsert).not.toHaveBeenCalled();
    }
  });
});
