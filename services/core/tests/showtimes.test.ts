import express from 'express';
import request from 'supertest';
import { describe, expect, it, vi } from 'vitest';
import { errorHandler } from '../src/http/errors.js';
import { createShowtimeOperationsRouter } from '../src/modules/showtimes/showtime.operations.router.js';
import type { ShowtimeOperations } from '../src/modules/showtimes/showtime.operations.js';
import { createShowtimesRouter } from '../src/modules/showtimes/showtime.router.js';
import type { ShowtimeRepository } from '../src/modules/showtimes/showtime.repository.js';
import { authenticate, bearer, CINEMA_A, CINEMA_B } from './helpers/auth.js';

const showtime = {
  id: '00000000-0000-4000-8000-000000000020',
  cinemaId: CINEMA_A,
  auditoriumId: '00000000-0000-4000-8000-000000000021',
  movieId: '00000000-0000-4000-8000-000000000022',
  startsAt: '2030-05-01T11:00:00Z',
  endsAt: '2030-05-01T13:00:00Z',
  format: '2D' as const,
  status: 'on_sale' as const,
};

function setup() {
  const ops = {
    list: vi.fn().mockResolvedValue({ items: [showtime], totalItems: 1 }),
    create: vi.fn().mockResolvedValue({ ...showtime, status: 'draft' }),
    reschedule: vi.fn().mockResolvedValue(showtime),
    transition: vi.fn().mockResolvedValue(showtime),
  } satisfies ShowtimeOperations;
  const publicReads = {
    list: vi.fn().mockResolvedValue({ items: [showtime], totalItems: 1 }),
    findById: vi.fn().mockResolvedValue(null),
    seats: vi
      .fn()
      .mockResolvedValue({ auditoriumId: showtime.auditoriumId, width: 20, height: 10, seats: [] }),
  } satisfies ShowtimeRepository;
  const app = express();
  app.use(express.json());
  app.use('/api/v1', createShowtimesRouter(publicReads));
  app.use('/api/v1', createShowtimeOperationsRouter(ops, authenticate));
  app.use(errorHandler);
  return { api: request(app), ops, publicReads };
}

describe('Showtime routes', () => {
  it('serves a public page and validates filters', async () => {
    const { api } = setup();
    const res = await api.get('/api/v1/showtimes?format=2D').expect(200);
    expect(res.body.data).toEqual([showtime]);
    expect(res.body.meta.pagination.totalItems).toBe(1);
    await api.get('/api/v1/showtimes?from=2030-05-02&to=2030-05-01').expect(400);
  });

  it('returns 404 for hidden details and marks availability no-store', async () => {
    const { api } = setup();
    await api.get('/api/v1/showtimes/' + showtime.id).expect(404);
    await api
      .get('/api/v1/showtimes/' + showtime.id + '/seats')
      .expect('Cache-Control', 'no-store')
      .expect(200);
  });

  it('returns the requested public showtime detail', async () => {
    const { api, publicReads } = setup();
    publicReads.findById.mockResolvedValue(showtime);
    const response = await api.get('/api/v1/showtimes/' + showtime.id).expect(200);
    expect(response.body.data).toEqual(showtime);
    expect(publicReads.findById).toHaveBeenCalledExactlyOnceWith(showtime.id);
  });

  it('does not let a manager reschedule another cinema’s showtime', async () => {
    const { api, ops } = setup();
    const { auditoriumId, movieId, startsAt, endsAt, format } = showtime;
    await api
      .put(`/api/v1/cinemas/${CINEMA_B}/showtimes/${showtime.id}`)
      .set('Authorization', await bearer('manager'))
      .send({ auditoriumId, movieId, startsAt, endsAt, format })
      .expect(404);
    expect(ops.reschedule).not.toHaveBeenCalled();
  });

  it('scopes a manager to their cinema and rejects staff writes', async () => {
    const { api, ops } = setup();
    const manager = await bearer('manager');
    await api
      .get('/api/v1/cinemas/' + CINEMA_A + '/showtimes')
      .set('Authorization', manager)
      .expect(200);
    await api
      .get('/api/v1/cinemas/' + CINEMA_B + '/showtimes')
      .set('Authorization', manager)
      .expect(404);
    await api
      .post('/api/v1/cinemas/' + CINEMA_A + '/showtimes')
      .set('Authorization', await bearer('staff'))
      .expect(403);
    expect(ops.list).toHaveBeenCalledTimes(1);
    expect(ops.create).not.toHaveBeenCalled();
  });

  it('creates drafts and validates scheduling and state input', async () => {
    const { api, ops } = setup();
    const path = '/api/v1/cinemas/' + CINEMA_A + '/showtimes';
    const auth = await bearer('admin');
    const { auditoriumId, movieId, startsAt, endsAt, format } = showtime;
    const body = { auditoriumId, movieId, startsAt, endsAt, format };
    const created = await api.post(path).set('Authorization', auth).send(body).expect(201);
    expect(created.body.data.status).toBe('draft');
    await api
      .post(path)
      .set('Authorization', auth)
      .send({ ...body, endsAt: startsAt })
      .expect(422);
    const resource = path + '/' + showtime.id;
    await api.put(resource).set('Authorization', auth).send(body).expect(200);
    await api
      .patch(resource + '/status')
      .set('Authorization', auth)
      .send({ status: 'on_sale' })
      .expect(200);
    await api
      .patch(resource + '/status')
      .set('Authorization', auth)
      .send({ status: 'cancelled' })
      .expect(200);
    expect(ops.transition).toHaveBeenLastCalledWith(CINEMA_A, showtime.id, 'cancelled');
    await api
      .patch(resource + '/status')
      .set('Authorization', auth)
      .send({ status: 'draft' })
      .expect(422);
    expect(ops.transition).toHaveBeenCalledTimes(2);
  });

  it('lists staff showtimes only through their cinema scope', async () => {
    const { api, ops } = setup();
    const staff = await bearer('staff');
    await api
      .get('/api/v1/cinemas/' + CINEMA_A + '/showtimes')
      .set('Authorization', staff)
      .expect(200);
    await api
      .get('/api/v1/cinemas/' + CINEMA_B + '/showtimes')
      .set('Authorization', staff)
      .expect(404);
    expect(ops.list).toHaveBeenCalledExactlyOnceWith(CINEMA_A, 1, 20, true);
  });

  it('maps PostgreSQL overlap conflicts to the public error code', async () => {
    const { api, ops } = setup();
    ops.transition.mockRejectedValue({ constraint: 'ex_showtimes_no_overlap' });
    const res = await api
      .patch('/api/v1/cinemas/' + CINEMA_A + '/showtimes/' + showtime.id + '/status')
      .set('Authorization', await bearer('manager'))
      .send({ status: 'scheduled' })
      .expect(409);
    expect(res.body.error.code).toBe('SHOWTIME_OVERLAP');
  });
});
