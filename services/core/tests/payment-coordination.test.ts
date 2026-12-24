import { randomUUID, createHmac } from 'node:crypto';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import express from 'express';
import request from 'supertest';
import type { Knex } from 'knex';
import { createCoreDatabase } from './helpers/pglite.mjs';
import { hashToken } from '../src/modules/auth/auth.crypto.js';
import { createBookingOperationsRouter } from '../src/modules/bookings/booking-operations.router.js';
import { createBookingsRouter } from '../src/modules/bookings/booking.router.js';
import { createBookingService } from '../src/modules/bookings/booking.service.js';
import { createPaymentCoordinator } from '../src/modules/bookings/payment-coordinator.js';
import { createPaymentWebhook } from '../src/modules/bookings/payment-webhook.js';
import { processRefunds } from '../src/modules/bookings/payment-client.js';
import { createShowtimeRepository } from '../src/modules/showtimes/showtime.repository.js';
import { createShowtimeOperations } from '../src/modules/showtimes/showtime.operations.js';
import { errorHandler } from '../src/http/errors.js';
import type {
  BankPayment,
  BankPaymentClient,
} from '../src/modules/bookings/bank-payment-client.js';

vi.mock('../src/config.js', () => ({
  config: { payment: { url: 'http://simulator', serviceKey: 'test' } },
}));
let fixture: Awaited<ReturnType<typeof createCoreDatabase>>,
  db: Knex,
  cinema: string,
  room: string,
  movie: string,
  user: string,
  showtime: string,
  seats: string[];
const owner = { userId: null, sessionHash: 'a'.repeat(64) },
  other = { userId: null, sessionHash: 'b'.repeat(64) };
let coordinator: ReturnType<typeof createPaymentCoordinator>,
  service: ReturnType<typeof createBookingService>,
  state: BankPayment | undefined;
let bankClient: BankPaymentClient;
let captureOnCancel = false,
  refundComplete = false;
const assertOutsideTransaction = () => expect(db.client.pool.numUsed()).toBe(0);
beforeAll(async () => {
  fixture = await createCoreDatabase();
  db = fixture.db;
  user = randomUUID();
  cinema = randomUUID();
  room = randomUUID();
  movie = randomUUID();
  showtime = randomUUID();
  seats = [randomUUID(), randomUUID()];
  await db('core.users').insert({ id: user });
  await db('core.cinemas').insert({ id: cinema, name: 'Test Cinema' });
  await db('core.auditoriums').insert({
    id: room,
    cinema_id: cinema,
    name: 'Room 1',
    width: 10,
    height: 5,
  });
  await db('core.movies').insert({ id: movie, title: 'Payment testing' });
  await db('core.seats').insert(
    seats.map((id, index) => ({
      id,
      auditorium_id: room,
      row_no: 1,
      col_no: index + 1,
      type: 'regular',
    })),
  );
  await db('core.seat_prices').insert({ seat_type: 'regular', format: '2D', price: 100000 });
  await db('core.showtimes').insert({
    id: showtime,
    cinema_id: cinema,
    auditorium_id: room,
    movie_id: movie,
    created_by: user,
    format: '2D',
    status: 'on_sale',
    start_time: new Date(Date.now() + 86400000),
    end_time: new Date(Date.now() + 90000000),
  });
}, 30000);
afterAll(async () => fixture?.close());
beforeEach(async () => {
  for (const table of [
    'webhook_events',
    'booking_refunds',
    'booking_payments',
    'booking_combos',
    'booking_seats',
    'bookings',
    'seat_holds',
  ])
    await db('core.' + table).del();
  state = undefined;
  captureOnCancel = false;
  refundComplete = false;
  const client: BankPaymentClient = {
    warmup: vi.fn(async () => {
      throw new Error('Payment is starting');
    }),
    async create(input) {
      assertOutsideTransaction();
      state ??= {
        id: randomUUID(),
        ...input,
        status: 'pending',
        bank: { status: 'open' },
        qr: { payload: 'apbank:pay:test', bankUrl: 'http://bank/?pay=test' },
      };
      return state;
    },
    async sync() {
      assertOutsideTransaction();
      return state!;
    },
    async cancel() {
      assertOutsideTransaction();
      state = { ...state!, status: captureOnCancel ? 'succeeded' : 'cancelled' };
      return state;
    },
    async refund(_id, amount) {
      assertOutsideTransaction();
      return {
        id: randomUUID(),
        paymentId: state!.id,
        bookingId: state!.bookingId,
        amount,
        currency: 'VND',
        status: 'pending',
      };
    },
    async refundStatus(id) {
      assertOutsideTransaction();
      return {
        id,
        paymentId: state!.id,
        bookingId: state!.bookingId,
        amount: 100000,
        currency: 'VND',
        status: refundComplete ? 'succeeded' : 'pending',
      };
    },
  };
  bankClient = client;
  coordinator = createPaymentCoordinator(db, client);
  service = createBookingService(db, undefined, coordinator);
});
async function booking(identity = owner, seatId = seats[0]) {
  await service.hold(showtime, identity, [seatId]);
  const { data } = await service.checkout(
    identity,
    {
      showtimeId: showtime,
      seatIds: [seatId],
      combos: [],
      contactName: 'School customer',
      contactEmail: 'customer@example.test',
      contactPhone: '0912345678',
    },
    randomUUID(),
  );
  expect(data.code).toBeNull();
  return data.bookingId;
}

describe('Core payment coordination with production SQL', () => {
  it('recovers a lost checkout response with the original payment key', async () => {
    const id = await booking();
    const create = bankClient.create;
    const calls = vi.spyOn(bankClient, 'create').mockImplementationOnce(async (input, key) => {
      await create(input, key);
      throw new Error('Timeout after creation');
    });
    await service.pay(id, owner);
    const original = state!.id;
    await db('core.booking_payments')
      .where({ booking_id: id })
      .update({ next_attempt_at: db.fn.now() });
    await coordinator.process();
    expect(calls).toHaveBeenCalledTimes(2);
    expect(calls.mock.calls[1]).toEqual(calls.mock.calls[0]);
    expect(state!.id).toBe(original);
    await expect(service.get(id, owner)).resolves.toMatchObject({
      paymentStatus: 'pending',
      payment: { qr: { bankUrl: 'http://bank/?pay=test' } },
    });
  });

  it('keeps the hold when warmup fails and only creates a QR on payment', async () => {
    const id = await booking();
    expect(coordinator.warmup).toHaveBeenCalledOnce();
    expect(state).toBeUndefined();
    await expect(service.pay(id, owner)).resolves.toMatchObject({
      payment: { qr: { bankUrl: 'http://bank/?pay=test' } },
    });
  });

  it('allows ten minutes after checkout, then rejects payment and makes the seat available', async () => {
    const id = await booking();
    const row = await db('core.bookings').where({ id }).first('created_at', 'hold_expires_at');
    expect(row.hold_expires_at.getTime() - row.created_at.getTime()).toBe(600_000);
    await expect(service.get(id, owner)).resolves.toMatchObject({
      expiresAt: row.hold_expires_at.toISOString(),
      paymentStatus: 'pending',
    });

    await db('core.bookings')
      .where({ id })
      .update({
        created_at: db.raw("clock_timestamp() - interval '11 minutes'"),
        hold_expires_at: db.raw("clock_timestamp() - interval '1 minute'"),
      });
    await expect(service.pay(id, owner)).rejects.toMatchObject({ code: 'CHECKOUT_EXPIRED' });
    await expect(service.get(id, owner)).resolves.toMatchObject({ ticketStatus: 'expired' });
    await expect(service.hold(showtime, other, [seats[0]])).resolves.toMatchObject({
      seatIds: [seats[0]],
    });
  });

  it('shares a hold and pending-booking limit across authentication states in one browser', async () => {
    const signedIn = { ...owner, userId: user };
    const first = await service.hold(showtime, owner, [seats[0]]);
    const replacement = await service.hold(showtime, signedIn, [seats[1]]);
    expect(replacement.expiresAt).toBe(first.expiresAt);
    expect(await db('core.seat_holds').pluck('seat_id')).toEqual([seats[1]]);

    const id = await booking(owner, seats[1]);
    await expect(service.get(id, signedIn)).rejects.toMatchObject({ status: 404 });
    for (const identity of [owner, signedIn]) {
      await expect(service.hold(showtime, identity, [seats[0]])).rejects.toMatchObject({
        code: 'BOOKING_ALREADY_PENDING',
      });
    }
    await expect(service.hold(showtime, other, [seats[0]])).resolves.toMatchObject({
      seatIds: [seats[0]],
    });
    await service.cancel(id, owner);
    await expect(service.hold(showtime, owner, [seats[1]])).resolves.toMatchObject({
      seatIds: [seats[1]],
    });
  });

  it('creates an asynchronous guest payment outside locks and withholds ticket until confirmation', async () => {
    const app = express();
    app.use(express.json());
    app.use(createBookingsRouter(service, (_req, _res, next) => next()));
    app.use(errorHandler);
    const api = request(app);
    const session = Buffer.alloc(32, 1).toString('base64url');
    const guest = { userId: null, sessionHash: hashToken(session) };
    const contact = { contactEmail: 'customer@example.test', contactPhone: '0912345678' };
    const checkout = {
      showtimeId: showtime,
      seatIds: [seats[0]],
      contactName: 'School customer',
      combos: [],
      ...contact,
    };
    await api
      .put(`/showtimes/${showtime}/hold`)
      .set('X-Booking-Session', session)
      .send({ seatIds: checkout.seatIds })
      .expect(200);
    await api.post('/bookings').set('X-Booking-Session', session).send(checkout).expect(400);
    const created = await api
      .post('/bookings')
      .set('X-Booking-Session', session)
      .set('Idempotency-Key', randomUUID())
      .send(checkout)
      .expect(201);
    const id = created.body.data.bookingId;
    const { code } = await db('core.bookings').where({ id }).first('code');
    const proof = { code, ...contact };

    const pay = (identity: string) =>
      api.post(`/bookings/${id}/payment`).set('X-Booking-Session', identity);
    await pay(Buffer.alloc(32, 2).toString('base64url')).expect(404);
    const pending = (await pay(session).expect(200)).body.data;
    expect(pending.status).toBe('pending');
    expect(pending.code).toBeNull();
    expect(pending).not.toHaveProperty('qrToken');
    const unknown = await api
      .post('/bookings/lookup')
      .send({ ...proof, contactPhone: '0912345679' })
      .expect(404);
    for (const path of ['/bookings/lookup', '/bookings/lookup/cancel']) {
      const response = await api.post(path).send(proof).expect(404);
      expect(response.body.error).toEqual(unknown.body.error);
    }
    expect(await service.get(id, guest)).toMatchObject({
      status: 'pending',
      code: null,
      bookingCode: null,
      canCancel: true,
    });

    state = { ...state!, status: 'succeeded' };
    await coordinator.reconcile(id);
    const paid = await service.get(id, guest);
    expect(paid).toMatchObject({ status: 'paid', code, bookingCode: code });
    expect(paid.qrToken).toHaveLength(64);
    const lookup = await api.post('/bookings/lookup').send(proof).expect(200);
    expect(lookup.body.data).toMatchObject({ bookingCode: code, ticketStatus: 'valid' });
    expect(lookup.body.data).not.toHaveProperty('qrToken');
    await coordinator.apply(state);
    expect((await db('core.bookings').where({ id }).first()).status).toBe('paid');
    const cancelled = await api.post('/bookings/lookup/cancel').send(proof).expect(200);
    expect(cancelled.body.data).toMatchObject({ bookingCode: code, ticketStatus: 'cancelled' });
  });
  it('preserves ownership for both guests and signed-in customers', async () => {
    const identity = { userId: user, sessionHash: 'c'.repeat(64) },
      id = await booking(identity);
    await expect(service.pay(id, other)).rejects.toMatchObject({ status: 404 });
    expect((await service.pay(id, identity)).status).toBe('pending');
    expect((await service.history(user, 1, 20)).data).toMatchObject([
      { bookingId: id, code: null, bookingCode: null },
    ]);
    await expect(service.get(id, owner)).rejects.toMatchObject({ status: 404 });
  });
  it('lists unpaid bookings in operations without exposing or matching their ticket code', async () => {
    const id = await booking();
    const { code } = await db('core.bookings').where({ id }).first('code');
    const api = request(
      express().use(
        createBookingOperationsRouter(
          db,
          (req, _res, next) => {
            req.user = { id: user, role: 'admin', cinemaId: null };
            next();
          },
          service,
        ),
      ),
    );
    const list = await api.get('/admin/bookings').expect(200);
    expect(list.body.data).toMatchObject([{ bookingId: id, bookingCode: null }]);
    const detail = await api.get(`/admin/bookings/${id}`).expect(200);
    expect(detail.body.data).toMatchObject({
      bookingId: id,
      bookingCode: null,
      cancelUntil: expect.any(String),
      cancellationPending: false,
    });
    const filtered = await api.get('/admin/bookings').query({ code }).expect(200);
    expect(filtered.body.data).toEqual([]);
  });
  it('keeps seats reserved past the local deadline until the provider outcome is final', async () => {
    const id = await booking();
    await service.pay(id, owner);
    await db('core.bookings')
      .where({ id })
      .update({
        created_at: new Date(Date.now() - 600000),
        hold_expires_at: new Date(Date.now() - 1000),
      });
    await expect(service.hold(showtime, other, [seats[0]])).rejects.toMatchObject({
      code: 'SEATS_UNAVAILABLE',
    });
    expect((await createShowtimeRepository(db).seats(showtime))?.seats[0].status).toBe('held');
    expect(await service.get(id, owner)).toMatchObject({
      status: 'pending',
      ticketStatus: 'pending',
      paymentStatus: 'reconciling',
      bookingCode: null,
    });
    state = { ...state!, status: 'expired' };
    await coordinator.apply(state);
    await expect(service.hold(showtime, other, [seats[0]])).resolves.toBeTruthy();
  });
  it('blocks showtime cancellation while a payment is unsettled and releases holds after resolution', async () => {
    const id = await booking();
    await service.pay(id, owner);
    await db('core.bookings')
      .where({ id })
      .update({
        created_at: new Date(Date.now() - 600_000),
        hold_expires_at: new Date(Date.now() - 1000),
      });
    await service.hold(showtime, other, [seats[1]]);
    const ops = createShowtimeOperations(db);
    await expect(ops.transition(cinema, showtime, 'cancelled')).rejects.toMatchObject({
      code: 'SHOWTIME_HAS_ACTIVE_BOOKINGS',
    });
    const publicReads = createShowtimeRepository(db);
    expect(await publicReads.findById(showtime)).toMatchObject({ status: 'on_sale' });
    state = { ...state!, status: 'expired' };
    await coordinator.apply(state);
    try {
      await expect(ops.transition(cinema, showtime, 'cancelled')).resolves.toMatchObject({
        status: 'cancelled',
      });
      await expect(ops.transition(cinema, showtime, 'cancelled')).resolves.toMatchObject({
        status: 'cancelled',
      });
      expect(await db('core.seat_holds').where({ showtime_id: showtime })).toEqual([]);
      expect(await publicReads.findById(showtime)).toBeNull();
      await expect(service.hold(showtime, other, [seats[1]])).rejects.toMatchObject({
        code: 'SHOWTIME_NOT_ON_SALE',
      });
    } finally {
      await db('core.showtimes').where({ id: showtime }).update({ status: 'on_sale' });
    }
  });
  it('rejects mismatched amount and ignores stale pending events after capture', async () => {
    const id = await booking();
    await service.pay(id, owner);
    await expect(
      coordinator.apply({ ...state!, amount: 1, status: 'succeeded' }),
    ).rejects.toMatchObject({ code: 'PAYMENT_CONFLICT' });
    const pending = state!;
    state = { ...state!, status: 'succeeded' };
    await coordinator.apply(state);
    await coordinator.apply(pending);
    expect((await service.get(id, owner)).status).toBe('paid');
  });
  it('rejects a payment ID belonging to a different booking with the same amount', async () => {
    const first = await booking();
    await service.pay(first, owner);
    const firstPayment = state!;
    state = undefined;
    const second = await booking(other, seats[1]);
    await service.pay(second, other);
    const secondPayment = state!;
    expect(secondPayment.amount).toBe(firstPayment.amount);
    expect(secondPayment.id).not.toBe(firstPayment.id);

    await expect(
      coordinator.apply({ ...firstPayment, id: secondPayment.id, status: 'succeeded' }),
    ).rejects.toMatchObject({ code: 'PAYMENT_CONFLICT' });
    for (const [id, identity] of [
      [first, owner],
      [second, other],
    ] as const) {
      const receipt = await service.get(id, identity);
      expect(receipt).toMatchObject({ status: 'pending', ticketStatus: 'pending' });
      expect(receipt).not.toHaveProperty('qrToken');
    }
  });
  it('cancels an approved pending checkout only after provider confirmation', async () => {
    const id = await booking();
    await service.pay(id, owner);
    const api = request(
      express()
        .use(
          createBookingOperationsRouter(
            db,
            (req, _res, next) => {
              req.user = { id: user, role: 'admin', cinemaId: null };
              next();
            },
            service,
          ),
        )
        .use(errorHandler),
    );
    const detailPath = `/admin/bookings/${id}`;
    const binding = db('core.booking_payments').where({ booking_id: id });
    await binding.clone().update({
      lease_id: randomUUID(),
      lease_until: new Date(Date.now() + 60_000),
    });
    const cancel = await api.post(detailPath + '/cancel').expect(200);
    expect(cancel.body.data.status).toBe('pending');
    const pending = await api.get(detailPath).expect(200);
    expect(pending.body.data).toMatchObject({
      status: 'pending',
      cancelUntil: null,
      cancellationPending: true,
    });
    await binding.clone().update({ lease_id: null, lease_until: null });
    await coordinator.reconcile(id);
    const cancelled = await api.get(detailPath).expect(200);
    expect(cancelled.body.data).toMatchObject({
      status: 'cancelled',
      cancelUntil: null,
      cancellationPending: false,
    });
    expect(await service.get(id, owner)).toMatchObject({ status: 'cancelled', bookingCode: null });
    expect(await db('core.bookings').where({ id }).first()).toMatchObject({
      cancelled_by: user,
      cancel_reason: 'staff',
    });
    expect((await db('core.booking_seats').where({ booking_id: id }).first()).active).toBe(false);
  });
  it('refunds a pre-migration simulated booking through the simulator after switching to AP Bank', async () => {
    const id = await booking();
    const simulated = createBookingService(db, async () => undefined);
    await simulated.pay(id, owner);
    await service.cancel(id, owner);
    await coordinator.processRefunds();
    const legacyRefund = vi.fn().mockResolvedValue(undefined);
    await processRefunds(db, legacyRefund);
    expect(legacyRefund).toHaveBeenCalledWith(`${id}/refund`, { amount: 100000 }, 'refunded');
    expect((await service.get(id, owner)).refund?.status).toBe('refunded');
  });
  it('keeps a webhook-confirmed refund final when an older pending response arrives', async () => {
    const id = await booking();
    await service.pay(id, owner);
    state = { ...state!, status: 'succeeded' };
    await coordinator.apply(state);
    await service.cancel(id, owner);
    const refundId = randomUUID();
    const race = createPaymentCoordinator(db, {
      async refund() {
        await db('core.booking_refunds')
          .where({ booking_id: id })
          .update({ refund_id: refundId, refunded_at: db.fn.now() });
        return {
          id: refundId,
          paymentId: state!.id,
          bookingId: id,
          amount: 100000,
          status: 'pending',
          currency: 'VND',
        };
      },
      create: vi.fn(),
      sync: vi.fn(),
      cancel: vi.fn(),
      refundStatus: vi.fn(),
    });
    await race.processRefunds();
    expect((await service.get(id, owner)).refund?.status).toBe('refunded');
    const legacyRefund = vi.fn().mockResolvedValue(undefined);
    await processRefunds(db, legacyRefund);
    expect(legacyRefund).not.toHaveBeenCalled();
  });
  it('compensates capture racing with cancellation, then tracks the actual refund', async () => {
    const id = await booking();
    await service.pay(id, owner);
    captureOnCancel = true;
    await service.cancel(id, owner);
    expect((await service.get(id, owner)).status).toBe('cancelled');
    expect((await db('core.booking_refunds').where({ booking_id: id }).first()).amount).toBe(
      100000,
    );
    await coordinator.processRefunds();
    expect(
      (await db('core.booking_refunds').where({ booking_id: id }).first()).refunded_at,
    ).toBeNull();
    refundComplete = true;
    await db('core.booking_refunds').update({ next_attempt_at: db.fn.now() });
    await coordinator.processRefunds();
    expect((await service.get(id, owner)).refund?.status).toBe('refunded');
  });
  it('verifies raw-body HMAC and atomically deduplicates success events', async () => {
    const id = await booking();
    await service.pay(id, owner);
    const app = express(),
      secret = 'core-payment-webhook-secret-at-least-32-bytes';
    app.use('/api/v1', createPaymentWebhook(db, secret));
    app.use(errorHandler);
    const eventId = randomUUID(),
      timestamp = String(Math.floor(Date.now() / 1000));
    const body = JSON.stringify({
      eventId,
      eventType: 'PaymentSucceeded',
      source: 'payment-service',
      version: 1,
      data: { ...state!, status: 'succeeded' },
    });
    const signature =
      'v1=' + createHmac('sha256', secret).update(`${timestamp}.${eventId}.${body}`).digest('hex');
    const post = (signatureValue: string, payload = body) =>
      request(app)
        .post('/api/v1/webhooks/payment-provider')
        .set('Content-Type', 'application/json')
        .set('X-Webhook-Timestamp', timestamp)
        .set('X-Webhook-Event-Id', eventId)
        .set('X-Webhook-Signature', signatureValue)
        .send(payload);
    await post('v1=forged').expect(401);
    await post(signature, body + ' ').expect(401);
    await post(signature).expect(200);
    await post(signature).expect(200);
    expect((await db('core.webhook_events').count('* as n').first())?.n).toBe(1);
    expect((await service.get(id, owner)).status).toBe('paid');
  });
});
