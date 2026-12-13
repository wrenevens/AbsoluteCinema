import { randomUUID } from 'node:crypto';
import { beforeAll, afterAll, beforeEach, it, expect, vi } from 'vitest';
import { createCoreDatabase } from './helpers/pglite.mjs';
import { createAuthRepository } from '../src/modules/auth/auth.repository.js';
import { createBookingService } from '../src/modules/bookings/booking.service.js';
import { processNotifications, decryptPayload } from '../src/modules/notifications/outbox.js';
vi.mock('../src/config.js', () => ({ config: {} }));
const secret = 'test-notification-encryption-secret-32-bytes';
let fixture, db, showtime, seat;
const input = () => ({
  email: randomUUID() + '@example.test',
  passwordHash: 'hashed',
  fullName: 'Customer',
  phoneNumber: null,
  verificationTokenHash: randomUUID().replaceAll('-', '').repeat(2),
  verificationLink: 'https://cinema.test/verify-email?token=PRIVATE',
});
const details = () => ({
  bookingId: randomUUID(),
  bookingCode: '1234567890',
  movieTitle: 'Movie',
  cinemaName: 'Cinema',
  auditoriumName: 'Room',
  startsAt: new Date(Date.now() + 86400000).toISOString(),
  endsAt: new Date(Date.now() + 90000000).toISOString(),
  seats: [{ rowNo: 1, colNo: 1 }],
  amount: 100000,
  currency: 'VND',
});
const options = (fetcher) => ({
  url: 'https://notification.test',
  key: 'test-key',
  secret,
  fetcher,
});
async function queue(extra = {}) {
  const [row] = await db('core.notification_outbox')
    .insert({
      event_key: randomUUID(),
      type: 'refund_requested',
      recipient: 'customer@example.test',
      payload: details(),
      expires_at: new Date(Date.now() + 86400000),
      ...extra,
    })
    .returning('*');
  return row;
}
const accepted = async (_url, init) =>
  Response.json({
    success: true,
    data: { eventId: JSON.parse(init.body).eventId, status: 'accepted' },
  });
beforeAll(async () => {
  fixture = await createCoreDatabase();
  db = fixture.db;
  const user = randomUUID(),
    cinema = randomUUID(),
    room = randomUUID(),
    movie = randomUUID();
  showtime = randomUUID();
  seat = randomUUID();
  await db('core.users').insert({ id: user });
  await db('core.cinemas').insert({ id: cinema, name: 'Cinema' });
  await db('core.auditoriums').insert({
    id: room,
    cinema_id: cinema,
    name: 'Room',
    width: 2,
    height: 2,
  });
  await db('core.movies').insert({ id: movie, title: 'Movie' });
  await db('core.seats').insert({
    id: seat,
    auditorium_id: room,
    row_no: 1,
    col_no: 1,
    type: 'regular',
  });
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
  await db('core.notification_outbox').del();
});
it('queues encrypted verification links in the account transaction, then scrubs accepted payloads', async () => {
  const repo = createAuthRepository(db, secret),
    data = input();
  await repo.createCustomer(data);
  const row = await db('core.notification_outbox').first();
  expect(JSON.stringify(row.payload)).not.toContain('PRIVATE');
  expect(decryptPayload(row.payload, secret)).toEqual({ link: data.verificationLink });
  const fetcher = vi.fn(async (url, init) => {
    expect(db.client.pool.numUsed()).toBe(0);
    expect(JSON.parse(init.body).data.link).toBe(data.verificationLink);
    return accepted(url, init);
  });
  expect(await processNotifications(db, options(fetcher))).toEqual({ accepted: 1, deferred: 0 });
  expect((await db('core.notification_outbox').first()).payload).toEqual({});
});
it('rolls back account creation if transactional email enqueue fails', async () => {
  const data = input();
  await expect(createAuthRepository(db, 'short').createCustomer(data)).rejects.toThrow();
  expect(await db('auth.accounts').where({ email: data.email }).first()).toBeUndefined();
});
it('suppresses verification messages invalidated by a resend', async () => {
  const repo = createAuthRepository(db, secret),
    data = input();
  const account = await repo.createCustomer(data);
  await repo.replaceOneTimeToken({
    userId: account.id,
    purpose: 'email_verification',
    tokenHash: 'b'.repeat(64),
    expiresAt: new Date(Date.now() + 900000),
    notification: { to: data.email, link: 'https://cinema.test/verify-email?token=NEW' },
  });
  const fetcher = vi.fn(accepted);
  await processNotifications(db, options(fetcher));
  expect(fetcher).toHaveBeenCalledTimes(1);
  expect(
    (await db('core.notification_outbox').select('status')).map((r) => r.status).sort(),
  ).toEqual(['cancelled', 'sent']);
});
it('expires messages before invoking Notification', async () => {
  await queue({ expires_at: new Date(Date.now() - 1000) });
  const fetcher = vi.fn(accepted);
  await processNotifications(db, options(fetcher));
  expect(fetcher).not.toHaveBeenCalled();
  expect((await db('core.notification_outbox').first()).status).toBe('expired');
});
it('retries uncertain delivery with the same event ID and backoff', async () => {
  const row = await queue();
  const fetcher = vi.fn().mockRejectedValueOnce(Error('timeout')).mockImplementation(accepted);
  await processNotifications(db, options(fetcher));
  let state = await db('core.notification_outbox').first();
  expect(state.status).toBe('retrying');
  expect(state.next_attempt_at.getTime()).toBeGreaterThan(Date.now());
  await db('core.notification_outbox').update({ next_attempt_at: new Date(0) });
  await processNotifications(db, options(fetcher));
  expect(JSON.parse(fetcher.mock.calls[0][1].body).eventId).toBe(row.id);
  expect(JSON.parse(fetcher.mock.calls[1][1].body).eventId).toBe(row.id);
  state = await db('core.notification_outbox').first();
  expect(state.status).toBe('sent');
});
it('fences concurrent dispatchers without holding a network transaction open', async () => {
  await queue();
  let release, started;
  const waiting = new Promise((r) => {
    started = r;
  });
  const gate = new Promise((r) => {
    release = r;
  });
  const fetcher = vi.fn(async (url, init) => {
    started();
    await gate;
    return accepted(url, init);
  });
  const first = processNotifications(db, options(fetcher));
  await waiting;
  expect(await processNotifications(db, options(fetcher))).toEqual({ accepted: 0, deferred: 0 });
  release();
  await first;
  expect(fetcher).toHaveBeenCalledTimes(1);
});
it('moves exhausted messages to failed and clears sensitive payloads', async () => {
  await queue({ attempts: 7 });
  await processNotifications(
    db,
    options(async () => {
      throw Error('secret password');
    }),
  );
  const row = await db('core.notification_outbox').first();
  expect(row.status).toBe('failed');
  expect(row.payload).toEqual({});
  expect(row.last_error).toBe('NOTIFICATION_UNAVAILABLE');
});
async function checkoutBooking(service, owner) {
  await service.hold(showtime, owner, [seat]);
  const { data: booking } = await service.checkout(
    owner,
    {
      showtimeId: showtime,
      seatIds: [seat],
      combos: [],
      contactName: 'Customer',
      contactEmail: 'customer@example.test',
      contactPhone: '0912345678',
    },
    randomUUID(),
  );
  return booking.bookingId;
}
it('queues business emails atomically once and suppresses tickets cancelled before dispatch', async () => {
  const service = createBookingService(db, async () => {}),
    owner = { userId: null, sessionHash: 'd'.repeat(64) };
  const bookingId = await checkoutBooking(service, owner);
  const b = await db('core.bookings').where({ id: bookingId }).first();
  await db('core.booking_payments').insert({
    booking_id: b.id,
    amount: b.total_amount,
    expires_at: b.hold_expires_at,
    status: 'pending',
    response: { bank: { status: 'open' }, qr: { bankUrl: 'https://ap-bank.vercel.app/?pay=test' } },
  });
  await db('core.booking_payments').where({ booking_id: b.id }).update({ status: 'succeeded' });
  await db('core.bookings')
    .where({ id: b.id })
    .update({ status: 'paid', paid_at: new Date(Date.now() - 7200000) });
  await db('core.bookings').where({ id: b.id }).update({ status: 'paid' });
  await service.cancel(b.id, owner);
  await db('core.booking_refunds').where({ booking_id: b.id }).update({ attempt_count: 8 });
  await db('core.booking_refunds').where({ booking_id: b.id }).update({ refunded_at: db.fn.now() });
  await db('core.booking_refunds').where({ booking_id: b.id }).update({ attempt_count: 9 });
  const kinds = (await db('core.notification_outbox').select('type')).map((r) => r.type);
  expect(kinds.sort()).toEqual(
    [
      'payment_requested',
      'ticket_issued',
      'booking_cancelled',
      'refund_requested',
      'refund_attention',
      'refund_completed',
    ].sort(),
  );
  const sent = [];
  await processNotifications(
    db,
    options(async (url, init) => {
      sent.push(JSON.parse(init.body).type);
      return accepted(url, init);
    }),
  );
  expect(sent).not.toContain('ticket_issued');
  expect(sent).not.toContain('payment_requested');
  expect(sent).toContain('refund_completed');
});

it('sends the showtime ID with queued tickets and records acceptance', async () => {
  const service = createBookingService(db, async () => {});
  const owner = { userId: null, sessionHash: 'e'.repeat(64) };
  const bookingId = await checkoutBooking(service, owner);
  const paid = await service.pay(bookingId, owner);
  const fetcher = vi.fn(accepted);
  expect(await processNotifications(db, options(fetcher))).toEqual({ accepted: 1, deferred: 0 });
  expect(JSON.parse(fetcher.mock.calls[0][1].body)).toMatchObject({
    type: 'ticket_issued',
    data: { bookingId, showtimeId: showtime, qrToken: paid.qrToken },
  });
  const booking = await db('core.bookings').where({ id: bookingId }).first('ticket_sent_at');
  expect(booking.ticket_sent_at).toBeInstanceOf(Date);
  await service.cancel(bookingId, owner);
});

it('keeps messages retryable without exhausting attempts while Gmail is unconfigured', async () => {
  await queue({ attempts: 7 });
  await processNotifications(
    db,
    options(async () =>
      Response.json({ success: false, error: { code: 'EMAIL_NOT_CONFIGURED' } }, { status: 503 }),
    ),
  );
  const row = await db('core.notification_outbox').first();
  expect(row.status).toBe('retrying');
  expect(row.attempts).toBe(7);
  expect(row.payload).not.toEqual({});
  expect(row.last_error).toBe('EMAIL_NOT_CONFIGURED');
});
