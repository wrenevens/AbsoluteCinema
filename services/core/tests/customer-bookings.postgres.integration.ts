import assert from 'node:assert/strict';
import { randomBytes, randomUUID } from 'node:crypto';
import { once } from 'node:events';
import type { AddressInfo } from 'node:net';
import { setTimeout as delay } from 'node:timers/promises';
import request from 'supertest';
import { WebSocket } from 'ws';
import { createApp } from '../src/app.js';
import { config } from '../src/config.js';
import { db } from '../src/db.js';
import { createTokenService } from '../src/modules/auth/token.service.js';
import { startSeatUpdates } from '../src/modules/showtimes/seat-updates.js';
import { createShowtimeRepository } from '../src/modules/showtimes/showtime.repository.js';

assert(config.env === 'development' && ['127.0.0.1', 'localhost', '::1'].includes(config.db.host));
assert.equal(config.db.database, 'cinema_core_db');

const app = createApp();
const sessionA = randomBytes(32).toString('base64url');
const sessionB = randomBytes(32).toString('base64url');
const api = request(app);
const root = '/api/v1';
const tokens = createTokenService({
  secret: config.auth.accessSecret,
  issuer: config.auth.issuer,
  audience: config.auth.audience,
  accessTtlSeconds: config.auth.accessTtlSeconds,
});
const owner = randomUUID();
const other = randomUUID();
const cinema = randomUUID();
const movie = randomUUID();
const roomA = randomUUID();
const roomB = randomUUID();
const sale = randomUUID();
const otherSale = randomUUID();
const differentRoom = randomUUID();
const running = randomUUID();
const hidden = randomUUID();
const bookedSeat = randomUUID();
const pendingSeat = randomUUID();
const contestedSeat = randomUUID();
const roomBSeat = randomUUID();
const paid = randomUUID();
const sold = randomUUID();
const pending = randomUUID();
const expired = randomUUID();
const code = () => randomBytes(5).toString('hex').toUpperCase();
const paidCode = code();
const pendingCode = code();
const expiredCode = code();
const contactEmail = 'integration@example.test';
const contactPhone = '0901234567';
const notFoundMessage = 'Không tìm thấy vé hoặc thông tin tra cứu không chính xác.';
const at = (minutes: number) => new Date(Date.now() + minutes * 60_000);
const bearer = async (id: string) =>
  `Bearer ${await tokens.signAccessToken({ id, role: 'customer', cinemaId: null })}`;

try {
  const foreignOrigin = 'https://untrusted.example';
  const preflight = await api
    .options(root + '/auth/refresh')
    .set('Origin', foreignOrigin)
    .set('Access-Control-Request-Method', 'POST')
    .expect(204);
  assert.equal(preflight.headers['access-control-allow-origin'], undefined);
  await api
    .post(root + '/auth/refresh')
    .set('Origin', foreignOrigin)
    .expect(403);
  const oversized = await api
    .post(root + '/bookings/lookup')
    .send({ code: 'a'.repeat(1024 * 1024) })
    .expect(413);
  assert.equal(oversized.body.error.code, 'PAYLOAD_TOO_LARGE');
  assert.equal(oversized.headers['x-content-type-options'], 'nosniff');

  const suspiciousQuery = "' OR 1=1 --";
  const suggestions = await api
    .get(root + '/movies/suggest')
    .query({ q: suspiciousQuery })
    .expect(200);
  assert.deepEqual(suggestions.body.data, []);
  await api
    .get(root + '/movies')
    .query({ sortBy: suspiciousQuery })
    .expect(400);

  await db('core.users').insert([{ id: owner }, { id: other }]);
  await db('core.cinemas').insert({ id: cinema, name: 'Cinema integration' });
  await db('core.movies').insert({ id: movie, title: 'Booking integration' });
  await db('core.auditoriums').insert([
    { id: roomA, cinema_id: cinema, name: 'Integration Room A', width: 4, height: 2 },
    { id: roomB, cinema_id: cinema, name: 'Integration Room B', width: 8, height: 3 },
  ]);
  await db('core.seats').insert([
    { id: bookedSeat, auditorium_id: roomA, row_no: 1, col_no: 1, type: 'regular' },
    { id: pendingSeat, auditorium_id: roomA, row_no: 1, col_no: 2, type: 'regular' },
    { id: contestedSeat, auditorium_id: roomA, row_no: 2, col_no: 3, type: 'couple' },
    { id: roomBSeat, auditorium_id: roomB, row_no: 3, col_no: 7, type: 'vip' },
  ]);
  const showtime = { cinema_id: cinema, movie_id: movie, created_by: owner, format: '2D' };
  await db('core.showtimes').insert([
    {
      ...showtime,
      id: running,
      auditorium_id: roomA,
      status: 'started',
      start_time: at(-20),
      end_time: at(20),
    },
    {
      ...showtime,
      id: sale,
      auditorium_id: roomA,
      status: 'on_sale',
      start_time: at(40),
      end_time: at(80),
    },
    {
      ...showtime,
      id: otherSale,
      auditorium_id: roomA,
      status: 'on_sale',
      start_time: at(100),
      end_time: at(140),
    },
    {
      ...showtime,
      id: differentRoom,
      auditorium_id: roomB,
      status: 'on_sale',
      start_time: at(40),
      end_time: at(80),
    },
    {
      ...showtime,
      id: hidden,
      auditorium_id: roomB,
      status: 'draft',
      start_time: at(100),
      end_time: at(140),
    },
  ]);
  const booking = {
    cinema_id: cinema,
    user_id: owner,
    total_amount: 100_000,
    contact_name: 'Local integration',
    contact_email: contactEmail,
    contact_phone: contactPhone,
    hold_expires_at: at(10),
  };
  await db('core.bookings').insert([
    {
      ...booking,
      id: paid,
      code: paidCode,
      showtime_id: running,
      status: 'paid',
      paid_at: at(-1),
      qr_token: randomBytes(32).toString('hex'),
    },
    {
      ...booking,
      id: pending,
      code: pendingCode,
      showtime_id: sale,
      status: 'pending',
      qr_token: randomBytes(32).toString('hex'),
    },
    {
      ...booking,
      id: sold,
      code: code(),
      showtime_id: sale,
      status: 'paid',
      paid_at: at(-1),
      qr_token: randomBytes(32).toString('hex'),
    },
    {
      ...booking,
      id: expired,
      code: expiredCode,
      contact_phone: null,
      showtime_id: sale,
      user_id: other,
      status: 'expired',
      qr_token: randomBytes(32).toString('hex'),
    },
  ]);
  await db('core.booking_seats').insert([
    { booking_id: paid, seat_id: bookedSeat, showtime_id: running, price: 100_000 },
    { booking_id: sold, seat_id: bookedSeat, showtime_id: sale, price: 100_000 },
    { booking_id: pending, seat_id: pendingSeat, showtime_id: sale, price: 100_000 },
  ]);

  const auth = await bearer(owner);
  const outsider = await bearer(other);
  const book = (id: string) => api.get(`${root}/bookings/${id}`).set('Authorization', auth);
  const lookupPath = `${root}/bookings/lookup`;
  const proof = { code: paidCode, contactEmail, contactPhone };
  const lookup = (body: Partial<typeof proof>) => api.post(lookupPath).send(body);
  for (const field of ['code', 'contactEmail', 'contactPhone'] as const) {
    const incomplete: Partial<typeof proof> = { ...proof };
    delete incomplete[field];
    await lookup(incomplete).expect(422);
  }
  for (const mismatch of [
    { code: code() },
    { contactEmail: 'someone-else@example.test' },
    { contactPhone: '0901234568' },
  ]) {
    const response = await lookup({ ...proof, ...mismatch }).expect(404);
    assert.equal(response.body.error.message, notFoundMessage);
    assert.equal(response.body.error.details, null);
  }
  const lookupData = (
    await lookup({
      code: paidCode.toLowerCase(),
      contactEmail: contactEmail.toUpperCase(),
      contactPhone: '090 123-4567',
    })
      .expect('Cache-Control', 'no-store')
      .expect(200)
  ).body.data;
  assert.equal(lookupData.ticketStatus, 'valid');
  assert.equal(lookupData.paymentStatus, 'paid');
  assert.equal(lookupData.bookingCode, paidCode);
  assert.equal(lookupData.canCancel, false);
  assert.equal(lookupData.qrToken, undefined);
  assert.equal(lookupData.contactEmail, undefined);
  assert.equal(lookupData.contactPhone, undefined);
  assert.equal(lookupData.id, undefined);
  assert.deepEqual(lookupData.seats, [{ rowNo: 1, colNo: 1 }]);
  await api.get(`${root}/bookings/${paid}`).set('Authorization', outsider).expect(404);
  await api.get(`${root}/me/bookings`).expect(401);
  const history = await api
    .get(`${root}/me/bookings?limit=1`)
    .set('Authorization', auth)
    .expect(200);
  assert.equal(history.body.data.length, 1);
  assert.equal(history.body.meta.pagination.totalItems, 3);
  const pendingData = (await book(pending).expect(200)).body.data;
  assert.equal(pendingData.ticketStatus, 'pending');
  assert.equal(pendingData.code, null);
  assert.equal(pendingData.bookingCode, null);
  await api.get(`${root}/showtimes/${running}/seats`).expect(404);
  const saleLayout = await api.get(`${root}/showtimes/${sale}/seats`).expect(200);
  assert.equal(
    saleLayout.body.data.seats.find(({ seatId }) => seatId === bookedSeat).status,
    'sold',
  );
  assert.equal(
    saleLayout.body.data.seats.find(({ seatId }) => seatId === pendingSeat).status,
    'held',
  );
  await assert.rejects(
    db('core.booking_seats').insert({
      booking_id: expired,
      seat_id: pendingSeat,
      showtime_id: sale,
      price: 100_000,
    }),
    { code: '23505' },
  );
  await db('core.showtimes').where({ id: running }).update({ end_time: db.fn.now() });
  const ended = (await book(paid).expect(200)).body.data;
  assert.equal(ended.ticketStatus, 'expired');
  assert.equal(ended.paymentStatus, 'paid');

  const cancel = (id: string, header = auth) =>
    api.post(`${root}/bookings/${id}/cancel`).set('Authorization', header);
  await cancel(paid).expect(409);
  await cancel(expired, outsider).expect(409);
  await cancel(pending, outsider).expect(404);
  const cancelByContact = (body: typeof proof) => api.post(`${lookupPath}/cancel`).send(body);
  const pendingProof = { ...proof, code: pendingCode };
  for (const response of [
    await lookup(pendingProof).expect(404),
    await cancelByContact(pendingProof).expect(404),
  ]) {
    assert.equal(response.body.error.message, notFoundMessage);
    assert.equal(response.body.error.details, null);
  }
  assert.equal((await book(pending).expect(200)).body.data.ticketStatus, 'pending');
  const cancelled = (await cancel(pending).expect(200)).body.data;
  assert.equal(cancelled.ticketStatus, 'cancelled');
  assert.equal(cancelled.refundStatus, null);
  assert.equal(cancelled.bookingCode, null);
  assert.deepEqual(cancelled.seats, [{ rowNo: 1, colNo: 2 }]);
  await lookup(pendingProof).expect(404);
  assert.equal(
    (await db('core.booking_seats').where({ booking_id: pending }).first()).active,
    false,
  );
  assert.equal((await cancel(pending).expect(200)).body.data.canCancel, false);
  await lookup(pendingProof).expect(429);
  const legacyLookup = await request(createApp())
    .post(lookupPath)
    .send({ ...proof, code: expiredCode })
    .expect(404);
  assert.equal(legacyLookup.body.error.message, notFoundMessage);
  await api.get(`${root}/bookings/${expired}`).set('Authorization', outsider).expect(200);

  const list = await api.get(`${root}/showtimes?movieId=${movie}&limit=2`).expect(200);
  assert.equal(list.body.meta.pagination.totalItems, 3);
  assert.equal(list.body.data.length, 2);
  const layoutPath = (id: string) => `${root}/showtimes/${id}/seats`;
  const holdPath = (id: string) => `${root}/showtimes/${id}/hold`;
  const readSeats = (id: string, session: string) =>
    api.get(layoutPath(id)).set('X-Booking-Session', session);
  const holdSeats = (session: string, seatIds: string[]) =>
    api.put(holdPath(sale)).set('X-Booking-Session', session).send({ seatIds });
  await api.get(layoutPath(hidden)).expect(404);
  const layout = (await api.get(layoutPath(sale)).expect(200)).body.data;
  assert.equal(layout.width, 4);
  assert.equal(layout.height, 2);
  assert.equal(layout.seats.find(({ seatId }) => seatId === pendingSeat).status, 'available');
  const otherLayout = (await api.get(layoutPath(differentRoom)).expect(200)).body.data;
  assert.equal(otherLayout.width, 8);
  assert.deepEqual(
    otherLayout.seats.map(({ seatId }) => seatId),
    [roomBSeat],
  );
  await api
    .put(holdPath(sale))
    .send({ seatIds: [contestedSeat] })
    .expect(400);
  await holdSeats(sessionA, [roomBSeat]).expect(409);

  const liveServer = app.listen(0, '127.0.0.1');
  await once(liveServer, 'listening');
  const port = (liveServer.address() as AddressInfo).port;
  const showtimes = createShowtimeRepository(db);
  const stopSeatUpdates = startSeatUpdates(liveServer, config.db, config.corsOrigins, async (id) =>
    Boolean(await showtimes.findById(id)),
  );
  async function connectSocket(id: string) {
    // The listener establishes its dedicated PostgreSQL connection asynchronously.
    for (let attempt = 0; attempt < 20; attempt += 1) {
      const socket = new WebSocket(`ws://127.0.0.1:${port}${layoutPath(id)}/live`, {
        origin: config.corsOrigins[0],
        handshakeTimeout: 1000,
      });
      try {
        const [, [frame]] = await Promise.all([
          once(socket, 'open'),
          once(socket, 'message', { signal: AbortSignal.timeout(3000) }),
        ]);
        assert.deepEqual(JSON.parse(frame.toString()), { type: 'seats.ready' });
        return socket;
      } catch (error) {
        if (!String(error).includes('503')) throw error;
        await delay(100);
      }
    }
    throw new Error('Seat WebSocket listener did not become ready.');
  }
  const nextUpdate = async (socket: WebSocket) => {
    const [frame] = await once(socket, 'message', { signal: AbortSignal.timeout(3000) });
    assert.deepEqual(JSON.parse(frame.toString()), { type: 'seats.changed' });
  };
  try {
    const [first, second, unrelated] = await Promise.all([
      connectSocket(sale),
      connectSocket(sale),
      connectSocket(otherSale),
    ]);
    let unrelatedUpdates = 0;
    unrelated.on('message', () => unrelatedUpdates++);
    const holdUpdates = Promise.all([nextUpdate(first), nextUpdate(second)]);
    const held = await holdSeats(sessionA, [contestedSeat]).expect(200);
    await holdUpdates;
    const ownerLayout = (await readSeats(sale, sessionA).expect(200)).body.data;
    const otherLayout = (await readSeats(sale, sessionB).expect(200)).body.data;
    assert.equal(ownerLayout.nextChangeAt, held.body.data.expiresAt);
    assert.equal(otherLayout.nextChangeAt, held.body.data.expiresAt);
    assert.equal(otherLayout.seats.find(({ seatId }) => seatId === contestedSeat).heldUntil, null);
    const releaseUpdates = Promise.all([nextUpdate(first), nextUpdate(second)]);
    await api.delete(holdPath(sale)).set('X-Booking-Session', sessionA).expect(204);
    await releaseUpdates;
    await delay(100);
    assert.equal(unrelatedUpdates, 0);
    console.log('PASS WebSocket hold and release events, scoped showtimes and expiry deadline');
  } finally {
    await stopSeatUpdates();
    await new Promise<void>((resolve) => liveServer.close(() => resolve()));
  }

  const holds = await Promise.all(
    [sessionA, sessionB].map((session) => holdSeats(session, [contestedSeat])),
  );
  assert.deepEqual(holds.map(({ status }) => status).sort(), [200, 409]);
  const winner = holds[0].status === 200 ? sessionA : sessionB;
  const loser = holds[0].status === 409 ? sessionA : sessionB;
  for (const session of [winner, loser]) {
    const response = await readSeats(sale, session).expect(200);
    const seat = response.body.data.seats.find(({ seatId }) => seatId === contestedSeat);
    assert.equal(seat.status, 'held');
    if (session === winner) assert.ok(Number.isFinite(Date.parse(seat.heldUntil)));
    else assert.equal(seat.heldUntil, null);
  }
  const independent = (await readSeats(otherSale, loser).expect(200)).body.data;
  assert.equal(
    independent.seats.find(({ seatId }) => seatId === contestedSeat).status,
    'available',
  );
  await api.delete(holdPath(sale)).expect(400);
  assert.equal(
    (await readSeats(sale, winner).expect(200)).body.data.seats.find(
      ({ seatId }) => seatId === contestedSeat,
    ).status,
    'held',
  );
  await api.delete(holdPath(sale)).set('X-Booking-Session', winner).expect(204);
  await holdSeats(loser, [contestedSeat]).expect(200);
  await db('core.seat_holds')
    .where({ showtime_id: sale, seat_id: contestedSeat })
    .update({
      created_at: at(-6),
      expires_at: at(-1),
    });
  assert.equal(
    (await readSeats(sale, loser).expect(200)).body.data.seats.find(
      ({ seatId }) => seatId === contestedSeat,
    ).status,
    'available',
  );
  await holdSeats(winner, [contestedSeat]).expect(200);
  console.log(
    'PASS PostgreSQL booking lookup, ownership, expiry, cancellation, layouts and concurrent holds',
  );
} finally {
  try {
    await db.transaction(async (trx) => {
      await trx('core.bookings').where('cinema_id', cinema).delete();
      await trx('core.showtimes').where('cinema_id', cinema).delete();
      await trx('core.seats').whereIn('auditorium_id', [roomA, roomB]).delete();
      await trx('core.auditoriums').where('cinema_id', cinema).delete();
      await trx('core.cinemas').where({ id: cinema }).delete();
      await trx('core.movies').where({ id: movie }).delete();
      await trx('core.users').whereIn('id', [owner, other]).delete();
    });
  } finally {
    await db.destroy();
  }
}
