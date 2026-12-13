import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import express from 'express';
import request from 'supertest';
import { db } from '../src/db.js';
import { db as paymentDb } from '../../payment/src/db.js';
import { createSimulationRouter } from '../../payment/src/simulation.js';
import { checkoutSchema, lookupSchema } from '../src/modules/bookings/booking.schemas.js';
import { createBookingService } from '../src/modules/bookings/booking.service.js';
import { createComboRepository } from '../src/modules/combos/combo.repository.js';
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
      const room = { id: randomUUID(), cinema_id: cinema.id };
      const [firstSeat, secondSeat, thirdSeat] = Array.from({ length: 3 }, () => randomUUID());
      await trx('core.auditoriums').insert({
        id: room.id,
        cinema_id: room.cinema_id,
        name: `Test ${room.id}`,
        width: 3,
        height: 1,
      });
      await trx('core.seats').insert(
        [firstSeat, secondSeat, thirdSeat].map((id, index) => ({
          id,
          auditorium_id: room.id,
          row_no: 1,
          col_no: index + 1,
          type: 'regular',
        })),
      );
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
      const seatIds = [firstSeat];
      const holds = () =>
        trx('core.seat_holds').where({ showtime_id: showtime.id }).orderBy('seat_id');
      await bookings.hold(showtime.id, other, [thirdSeat]);
      const contested = await holds();
      await assert.rejects(bookings.hold(showtime.id, guest, [firstSeat, thirdSeat, secondSeat]), {
        code: 'SEATS_UNAVAILABLE',
      });
      assert.deepEqual(await holds(), contested);

      const hold = await bookings.hold(showtime.id, guest, seatIds);
      const beforeReplacement = await holds();
      await assert.rejects(bookings.hold(showtime.id, guest, [secondSeat, thirdSeat]), {
        code: 'SEATS_UNAVAILABLE',
      });
      assert.deepEqual(await holds(), beforeReplacement);
      await bookings.release(showtime.id, other);

      const repeatedHold = await bookings.hold(showtime.id, guest, seatIds);
      assert.equal(repeatedHold.expiresAt, hold.expiresAt);
      await assert.rejects(bookings.hold(showtime.id, other, seatIds), {
        code: 'SEATS_UNAVAILABLE',
      });
      const combo = await createComboRepository(trx).create({
        name: 'Checkout test combo',
        price: 12000,
      });
      const input = checkoutSchema.parse({
        showtimeId: showtime.id,
        seatIds,
        contactName: 'Test Buyer',
        contactEmail: 'tickets@example.test',
        contactPhone: '+84 901-234-567',
        combos: [{ comboId: combo.id, quantity: 1 }],
      });
      const key = randomUUID();
      const injectedFailure = new Error('Remove the test checkout constraint');
      const beforeCheckout = await holds();
      await assert.rejects(
        trx.transaction(async (faultTrx) => {
          await faultTrx.raw(
            'ALTER TABLE core.booking_seats ADD CONSTRAINT test_checkout_failure CHECK (price < 0) NOT VALID',
          );
          const faultyCheckout = createBookingService(faultTrx, sendPayment);
          await assert.rejects(faultyCheckout.checkout(guest, input, key), {
            constraint: 'test_checkout_failure',
          });
          assert.deepEqual(await faultTrx('core.bookings').where({ showtime_id: showtime.id }), []);
          assert.deepEqual(
            await faultTrx('core.booking_seats').where({ showtime_id: showtime.id }),
            [],
          );
          assert.deepEqual(
            await faultTrx('core.seat_holds')
              .where({ showtime_id: showtime.id })
              .orderBy('seat_id'),
            beforeCheckout,
          );
          throw injectedFailure;
        }),
        (error) => error === injectedFailure,
      );
      const { data } = await bookings.checkout(guest, input, key);
      assert.equal((await bookings.checkout(guest, input, key)).data.bookingId, data.bookingId);
      await assert.rejects(
        bookings.checkout(guest, { ...input, combos: [{ comboId: combo.id, quantity: 2 }] }, key),
        { code: 'IDEMPOTENCY_CONFLICT' },
      );
      assert.deepEqual((await bookings.checkout(guest, input, key)).data, data);
      assert.equal(data.code, null);
      const savedCombos = await trx('core.booking_combos')
        .where({ booking_id: data.bookingId })
        .select('combo_id', 'quantity', 'unit_price');
      assert.deepEqual(savedCombos, [{ combo_id: combo.id, quantity: 1, unit_price: 12000 }]);
      await assert.rejects(bookings.get(data.bookingId, other), { code: 'RESOURCE_NOT_FOUND' });
      const paid = await bookings.pay(data.bookingId, guest);
      assert.equal(paid.status, 'paid');
      assert.match(paid.qrToken ?? '', /^[a-f0-9]{64}$/);
      assert.equal((await bookings.pay(data.bookingId, guest)).qrToken, paid.qrToken);
      const proof = lookupSchema.parse({
        code: paid.code,
        contactEmail: input.contactEmail,
        contactPhone: '+84.901.234.567',
      });
      const ticket = await bookings.lookup(proof);
      assert.equal(ticket.paymentStatus, 'paid');
      assert.equal(ticket.ticketStatus, 'valid');
      assert.equal(ticket.bookingCode, paid.code);

      await updatePolicy(240, 50).expect(200);
      assert.equal((await bookings.get(data.bookingId, guest)).canCancel, false);
      await assert.rejects(bookings.cancel(null, proof), { code: 'BOOKING_NOT_CANCELLABLE' });
      await updatePolicy(120, 50).expect(200);
      assert.equal((await bookings.get(data.bookingId, guest)).canCancel, true);
      assert.equal((await bookings.cancel(null, proof)).status, 'cancelled');
      assert.equal((await bookings.cancel(null, proof)).status, 'cancelled');
      assert.equal((await bookings.lookup(proof)).bookingCode, paid.code);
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
      assert.equal(layout?.seats.find((seat) => seat.seatId === firstSeat)?.status, 'available');
      await bookings.hold(showtime.id, other, seatIds);
      const { data: resale } = await bookings.checkout(other, input, randomUUID());
      assert.equal((await bookings.pay(resale.bookingId, other)).status, 'paid');
      assert.equal((await bookings.cancel(null, proof)).status, 'cancelled');
      assert.equal((await bookings.get(resale.bookingId, other)).ticketStatus, 'valid');
      const assignments = await trx('core.booking_seats')
        .where({ showtime_id: showtime.id, seat_id: firstSeat, active: true })
        .pluck('booking_id');
      assert.deepEqual(assignments, [resale.bookingId]);
      assert.equal(
        (await trx('core.booking_refunds').where({ booking_id: data.bookingId })).length,
        1,
      );

      const legacySeatIds = [secondSeat];
      await bookings.hold(showtime.id, other, legacySeatIds);
      const { contactPhone: _phone, ...legacyInput } = input;
      await assert.rejects(
        bookings.checkout(other, { ...legacyInput, seatIds: legacySeatIds }, randomUUID()),
        {
          code: 'VALIDATION_ERROR',
        },
      );
      const { data: legacy } = await bookings.checkout(
        other,
        { ...input, seatIds: legacySeatIds },
        randomUUID(),
      );
      await trx('core.bookings').where({ id: legacy.bookingId }).update({ contact_phone: null });
      assert.equal((await bookings.get(legacy.bookingId, other)).status, 'pending');
      const legacyPaid = await bookings.pay(legacy.bookingId, other);
      assert.ok(legacyPaid.code);
      await assert.rejects(bookings.lookup({ ...proof, code: legacyPaid.code }), {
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
