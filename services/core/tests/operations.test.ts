import { randomUUID } from 'node:crypto';
import express from 'express';
import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { errorHandler } from '../src/http/errors.js';
import { createBookingOperationsRouter } from '../src/modules/bookings/booking-operations.router.js';
import { createAnalyticsRouter } from '../src/modules/reports/analytics.router.js';
import { createCheckInRouter } from '../src/modules/tickets/check-in.router.js';
import { ADMIN_AUTH, authenticate, bearer, CINEMA_A, CINEMA_B } from './helpers/auth.js';
import { createCoreDatabase } from './helpers/pglite.mjs';

const staffId = '00000000-0000-4000-8000-000000000003';
const movieId = randomUUID();
const showtimeA = randomUUID();
const showtimeB = randomUUID();
const paidId = randomUUID();
const paidToken = 'a'.repeat(64);
const pendingToken = 'b'.repeat(64);
const date = '2035-07-15';
const screening = `/api/v1/cinemas/${CINEMA_A}/showtimes/${showtimeA}`;
const scan = screening + '/check-in';
const roster = screening + '/attendees';
const report = '/api/v1/reports/analytics';
const range = { range: 'custom', from: date, to: date };

let fixture: Awaited<ReturnType<typeof createCoreDatabase>>;
let api: ReturnType<typeof request>;
let staff: string;
let manager: string;

beforeAll(async () => {
  fixture = await createCoreDatabase();
  const { db } = fixture;
  await db('core.users').insert({ id: staffId });
  await db('core.cinemas').insert([
    { id: CINEMA_A, name: 'Cinema A' },
    { id: CINEMA_B, name: 'Cinema B' },
  ]);
  await db('core.movies').insert({ id: movieId, title: 'Operations film' });
  const rooms = await db('core.auditoriums')
    .insert(
      [CINEMA_A, CINEMA_B].map((cinema_id) => ({
        cinema_id,
        name: 'Room 1',
        width: 2,
        height: 2,
      })),
    )
    .returning(['id', 'cinema_id']);
  await db('core.showtimes').insert(
    rooms.map(({ id, cinema_id }) => ({
      id: cinema_id === CINEMA_A ? showtimeA : showtimeB,
      cinema_id,
      auditorium_id: id,
      movie_id: movieId,
      created_by: staffId,
      format: '2D',
      status: 'on_sale',
      sales_capacity: 4,
      start_time: `${date}T10:00:00Z`,
      end_time: `${date}T12:00:00Z`,
    })),
  );
  const booking = {
    showtime_id: showtimeA,
    cinema_id: CINEMA_A,
    total_amount: 100_000,
    contact_name: 'Ticket customer',
    contact_email: 'ticket@example.test',
    contact_phone: '0901234567',
    hold_expires_at: new Date(Date.now() + 5 * 60_000),
  };
  await db('core.bookings').insert([
    {
      ...booking,
      id: paidId,
      code: '1111111111',
      qr_token: paidToken,
      status: 'paid',
      paid_at: db.fn.now(),
    },
    {
      ...booking,
      code: '2222222222',
      qr_token: pendingToken,
      status: 'pending',
      paid_at: null,
    },
  ]);

  const app = express();
  app.use(express.json());
  app.use('/api/v1', createCheckInRouter(db, authenticate));
  app.use('/api/v1', createBookingOperationsRouter(db, authenticate, { cancel: vi.fn() }));
  app.use('/api/v1', createAnalyticsRouter(db, authenticate));
  app.use(errorHandler);
  api = request(app);
  [staff, manager] = await Promise.all([bearer('staff'), bearer('manager')]);
});

afterAll(async () => fixture?.close());

describe('ticket check-in and roster', () => {
  beforeEach(async () => {
    await fixture.db('core.bookings').where({ id: paidId }).update({
      status: 'paid',
      checked_in_at: null,
      checked_in_by: null,
    });
  });

  it('records a paid ticket and its operator', async () => {
    const response = await api
      .post(scan)
      .set('Authorization', staff)
      .send({ qrToken: paidToken })
      .expect('Cache-Control', 'no-store')
      .expect(200);
    expect(response.body.data).toMatchObject({
      bookingId: paidId,
      status: 'checked_in',
      alreadyCheckedIn: false,
    });
    expect(await fixture.db('core.bookings').where({ id: paidId }).first('checked_in_by')).toEqual({
      checked_in_by: staffId,
    });
  });

  it('returns the original timestamp on a repeated scan', async () => {
    const checkIn = () => api.post(scan).set('Authorization', staff).send({ qrToken: paidToken });
    const first = await checkIn().expect(200);
    const second = await checkIn().expect(200);
    expect(second.body.data).toMatchObject({
      bookingId: paidId,
      checkedInAt: first.body.data.checkedInAt,
      alreadyCheckedIn: true,
    });
  });

  it('requires authentication to scan a ticket', async () => {
    await api.post(scan).send({ qrToken: paidToken }).expect(401);
  });

  it('validates the ticket code before check-in', async () => {
    await api.post(scan).set('Authorization', staff).send({ qrToken: '' }).expect(422);
  });

  it('keeps an unpaid booking pending when check-in is refused', async () => {
    const response = await api
      .post(scan)
      .set('Authorization', staff)
      .send({ qrToken: pendingToken })
      .expect(409);
    expect(response.body.error.code).toBe('TICKET_NOT_ELIGIBLE');
    expect(
      await fixture.db('core.bookings').where({ qr_token: pendingToken }).first('status'),
    ).toEqual({
      status: 'pending',
    });
  });

  it('lists paid attendees without contact details or ticket credentials', async () => {
    const response = await api
      .get(roster)
      .set('Authorization', staff)
      .expect('Cache-Control', 'no-store')
      .expect(200);
    expect(response.body.data).toEqual([
      {
        bookingId: paidId,
        bookingCode: '1111111111',
        contactName: 'Ticket customer',
        status: 'paid',
        checkedInAt: null,
        seats: [],
      },
    ]);
    expect(response.body.meta.pagination.totalItems).toBe(1);
  });

  it('requires the roster permission for customer accounts', async () => {
    await api
      .get(roster)
      .set('Authorization', await bearer('customer'))
      .expect(403);
  });

  it('limits the roster to the assigned cinema', async () => {
    await api
      .get(`/api/v1/cinemas/${CINEMA_B}/showtimes/${showtimeB}/attendees`)
      .set('Authorization', staff)
      .expect(404);
  });
});

describe('analytics reports', () => {
  it('combines cinema totals across a paginated result', async () => {
    const response = await api
      .get(report)
      .set('Authorization', ADMIN_AUTH)
      .query({ ...range, limit: 1 })
      .expect('Cache-Control', 'no-store')
      .expect(200);
    expect(response.body.data.records).toHaveLength(1);
    expect(response.body.data.totals).toMatchObject({ showtimes: 2, capacity: 8 });
    expect(response.body.meta.pagination).toMatchObject({ totalItems: 2, totalPages: 2 });
  });

  it('defaults a manager report to the assigned cinema', async () => {
    const response = await api.get(report).set('Authorization', manager).query(range).expect(200);
    expect(response.body.data.records).toMatchObject([{ id: showtimeA, branchId: CINEMA_A }]);
    expect(response.body.data.totals.showtimes).toBe(1);
  });

  it('returns an empty page with the original totals beyond the last page', async () => {
    const response = await api
      .get(report)
      .set('Authorization', ADMIN_AUTH)
      .query({ ...range, limit: 1, page: 3 })
      .expect(200);
    expect(response.body.data.records).toEqual([]);
    expect(response.body.meta.pagination.totalItems).toBe(2);
  });

  it('requires authentication', async () => {
    await api.get(report).query(range).expect(401);
  });

  it('rejects staff access', async () => {
    await api.get(report).query(range).set('Authorization', staff).expect(403);
  });

  it('requires a cinema assignment for managers', async () => {
    await api
      .get(report)
      .query(range)
      .set('Authorization', await bearer('manager', null))
      .expect(403);
  });

  it('rejects requests for a cinema outside the manager scope', async () => {
    await api
      .get(report)
      .query({ ...range, branchId: CINEMA_B })
      .set('Authorization', manager)
      .expect(404);
  });

  it.each([
    ['missing end date', { ...range, to: undefined }],
    ['end before start', { ...range, to: '2035-07-14' }],
    ['more than one year', { ...range, to: '2037-01-01' }],
    ['page size over 100', { ...range, limit: 101 }],
  ])('rejects %s', async (_label, query) => {
    const response = await api
      .get(report)
      .set('Authorization', ADMIN_AUTH)
      .query(query)
      .expect(400);
    expect(response.body.error.code).toBe('VALIDATION_ERROR');
  });
});
