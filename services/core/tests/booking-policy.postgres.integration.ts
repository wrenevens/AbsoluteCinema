import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import express from 'express';
import request from 'supertest';
import { db } from '../src/db.js';
import { db as paymentDb } from '../../payment/src/db.js';
import { createSimulationRouter } from '../../payment/src/simulation.js';
import { checkoutSchema, lookupSchema } from '../src/modules/bookings/booking.schemas.js';
import { createBookingService } from '../src/modules/bookings/booking.service.js';
import { createBookingPolicyRouter } from '../src/modules/bookings/policy.js';
import { processRefunds } from '../src/modules/bookings/payment-client.js';
import { createShowtimeOperations } from '../src/modules/showtimes/showtime.operations.js';
import { createShowtimeRepository } from '../src/modules/showtimes/showtime.repository.js';
import { errorHandler } from '../src/http/errors.js';

const rollback = new Error('Rollback integration fixtures');
try {
  await paymentDb.transaction(async (paymentTrx) => {
    const paymentApp = express();
    paymentApp.use(express.json());
    paymentApp.use(createSimulationRouter(paymentTrx, 'integration-service-key'));
    const sendPayment = async (path: string, body: object, status: string) => {
      const res = await request(paymentApp)
        .put('/internal/simulated-payments/' + path)
        .set('X-Service-Key', 'integration-service-key')
        .send(body)
        .expect(200);
      assert.equal(res.body.data.status, status);
    };

    await db.transaction(async (trx) => {
      const cinema = await trx('core.cinemas').first('id');
      const movie = await trx('core.movies').first('id');
      const actor = await trx('core.users').first('id');
      assert.ok(cinema && movie && actor, 'Seed your local development database first.');
      const room = { id: randomUUID(), cinema_id: cinema.id, seat_id: randomUUID() };
      await trx('core.auditoriums').insert({
        id: room.id,
        cinema_id: room.cinema_id,
        name: `Test ${room.id}`,
        width: 1,
        height: 1,
      });
      await trx('core.seats').insert({
        id: room.seat_id,
        auditorium_id: room.id,
        row_no: 1,
        col_no: 1,
        type: 'regular',
      });
      const startsAt = new Date(Date.now() + 180 * 60_000);
      const ops = createShowtimeOperations(trx);
      const showtime = await ops.create(room.cinema_id, actor.id, {
        auditoriumId: room.id,
        movieId: movie.id,
        startsAt: startsAt.toISOString(),
        endsAt: new Date(startsAt.getTime() + 7200000).toISOString(),
        format: '2D',
      });
      await ops.transition(room.cinema_id, showtime.id, 'scheduled');
      await ops.transition(room.cinema_id, showtime.id, 'on_sale');

      const admin = express();
      admin.use(express.json());
      admin.use(
        createBookingPolicyRouter(trx, (req, _res, next) => {
          req.user = {
            id: actor.id,
            role: req.get('X-Test-Staff') ? 'staff' : 'admin',
            cinemaId: null,
          };
          next();
        }),
      );
      admin.use(errorHandler);
      const policyPath = '/admin/booking-policy';
      const updatePolicy = (minutes: number, refundPercent: number) =>
        request(admin).put(policyPath).send({
          paidCancellationEnabled: true,
          cancellationCutoffMinutes: minutes,
          refundPercent,
        });
      await request(admin).get(policyPath).expect(200);
      await request(admin).get(policyPath).set('X-Test-Staff', '1').expect(403);
      await updatePolicy(180, 101).expect(422);

      const bookings = createBookingService(trx, sendPayment);
      const guest = { userId: null, sessionHash: 'a'.repeat(64) };
      const other = { userId: null, sessionHash: 'b'.repeat(64) };
      const seatIds = [room.seat_id];
      const hold = await bookings.hold(showtime.id, guest, seatIds);
      const repeatedHold = await bookings.hold(showtime.id, guest, seatIds);
      assert.equal(repeatedHold.expiresAt, hold.expiresAt);
      await assert.rejects(bookings.hold(showtime.id, other, seatIds), {
        code: 'SEATS_UNAVAILABLE',
      });
      const input = checkoutSchema.parse({
        showtimeId: showtime.id,
        seatIds,
        contactName: 'Test Buyer',
        contactEmail: 'tickets@example.test',
        contactPhone: '+84 901-234-567',
        combos: [],
      });
      const key = randomUUID();
      const { data } = await bookings.checkout(guest, input, key);
      assert.equal((await bookings.checkout(guest, input, key)).data.bookingId, data.bookingId);
      await assert.rejects(bookings.checkout(guest, { ...input, contactName: 'Changed' }, key), {
        code: 'IDEMPOTENCY_CONFLICT',
      });
      await assert.rejects(bookings.get(data.bookingId, other), { code: 'RESOURCE_NOT_FOUND' });
      const paid = await bookings.pay(data.bookingId, guest);
      assert.equal(paid.status, 'paid');
      assert.match(paid.qrToken ?? '', /^[a-f0-9]{64}$/);
      assert.equal((await bookings.pay(data.bookingId, guest)).qrToken, paid.qrToken);
      const proof = lookupSchema.parse({
        code: data.code,
        contactEmail: input.contactEmail,
        contactPhone: '+84.901.234.567',
      });
      const ticket = await bookings.lookup(proof);
      assert.equal(ticket.paymentStatus, 'paid');
      assert.equal(ticket.ticketStatus, 'valid');

      await updatePolicy(240, 50).expect(200);
      assert.equal((await bookings.get(data.bookingId, guest)).canCancel, false);
      await assert.rejects(bookings.cancel(null, proof), { code: 'BOOKING_NOT_CANCELLABLE' });
      await updatePolicy(120, 50).expect(200);
      assert.equal((await bookings.get(data.bookingId, guest)).canCancel, true);
      assert.equal((await bookings.cancel(null, proof)).status, 'cancelled');
      assert.equal((await bookings.cancel(null, proof)).status, 'cancelled');
      assert.deepEqual((await bookings.get(data.bookingId, guest)).refund, {
        amount: Math.floor(data.totalAmount / 2),
        status: 'pending',
      });
      assert.equal((await bookings.get(data.bookingId, guest)).refundStatus, 'pending');
      await processRefunds(trx, sendPayment);
      assert.deepEqual((await bookings.get(data.bookingId, guest)).refund, {
        amount: Math.floor(data.totalAmount / 2),
        status: 'refunded',
      });
      assert.equal((await bookings.get(data.bookingId, guest)).refundStatus, 'refunded');
      const layout = await createShowtimeRepository(trx).seats(showtime.id);
      assert.equal(layout?.seats.find((seat) => seat.seatId === room.seat_id)?.status, 'available');
      await bookings.hold(showtime.id, other, seatIds);
      const { contactPhone: _phone, ...legacyInput } = input;
      await assert.rejects(bookings.checkout(other, legacyInput, randomUUID()), {
        code: 'VALIDATION_ERROR',
      });
      const { data: legacy } = await bookings.checkout(other, input, randomUUID());
      await trx('core.bookings').where({ id: legacy.bookingId }).update({ contact_phone: null });
      assert.equal((await bookings.get(legacy.bookingId, other)).status, 'pending');
      await assert.rejects(bookings.lookup({ ...proof, code: legacy.code }), {
        code: 'RESOURCE_NOT_FOUND',
      });
      throw rollback;
    });
  });
} catch (error) {
  if (error !== rollback) throw error;
  console.log('Booking policy, checkout and simulated refunds passed (fixtures rolled back).');
} finally {
  await Promise.all([db.destroy(), paymentDb.destroy()]);
}
