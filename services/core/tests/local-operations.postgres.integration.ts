import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import express from 'express';
import request from 'supertest';
import { db } from '../src/db.js';
import { errorHandler } from '../src/http/errors.js';
import { createBookingOperationsRouter } from '../src/modules/bookings/booking-operations.router.js';
import { createBookingService } from '../src/modules/bookings/booking.service.js';
import { createComboRepository } from '../src/modules/combos/combo.repository.js';
import { createAnalyticsRouter } from '../src/modules/reports/analytics.router.js';
import { createShowtimeOperations } from '../src/modules/showtimes/showtime.operations.js';
import { createShowtimeRepository } from '../src/modules/showtimes/showtime.repository.js';
import { showtimeQuerySchema } from '../src/modules/showtimes/showtime.schemas.js';
import { createCheckInRouter } from '../src/modules/tickets/check-in.router.js';
import { processTicketEmails } from '../src/modules/tickets/ticket-delivery.js';
import { ADMIN_AUTH, authenticate, bearer, CINEMA_A, CINEMA_B } from './helpers/auth.js';

const rollback = new Error('Roll back test fixtures');
try {
  await db.transaction(async (trx) => {
    const room = await trx('core.auditoriums').where('cinema_id', CINEMA_A).first('id');
    const otherRoom = await trx('core.auditoriums').where('cinema_id', CINEMA_B).first('id');
    const admin = await trx('auth.user_roles').where('role', 'admin').first('user_id');
    assert.ok(
      room && otherRoom && admin,
      'Seed the local Core database before running this check.',
    );
    const [movie] = await trx('core.movies')
      .insert({ title: 'Operations test movie' })
      .returning('id');
    const seats = await trx('core.seats').where('auditorium_id', room.id).orderBy('id').limit(3);
    const otherSeat = await trx('core.seats')
      .where('auditorium_id', otherRoom.id)
      .orderBy('id')
      .first();
    assert.equal(seats.length, 3);
    assert.ok(otherSeat);
    const startsAt = new Date(Date.now() + 16 * 86_400_000);
    startsAt.setUTCHours(16, 59, 0, 0);
    const midnight = new Date(startsAt.getTime() + 60_000);
    const endsAt = new Date(startsAt.getTime() + 7_200_000);
    const ops = createShowtimeOperations(trx);
    const show = await ops.create(CINEMA_A, admin.user_id, {
      auditoriumId: room.id,
      movieId: movie.id,
      format: '2D',
      startsAt: startsAt.toISOString(),
      endsAt: endsAt.toISOString(),
    });
    await ops.transition(CINEMA_A, show.id, 'scheduled');
    await ops.transition(CINEMA_A, show.id, 'on_sale');
    const otherShow = await ops.create(CINEMA_B, admin.user_id, {
      auditoriumId: otherRoom.id,
      movieId: movie.id,
      format: '2D',
      startsAt: midnight.toISOString(),
      endsAt: new Date(midnight.getTime() + 7_200_000).toISOString(),
    });
    await ops.transition(CINEMA_B, otherShow.id, 'scheduled');
    await ops.transition(CINEMA_B, otherShow.id, 'on_sale');
    const capacity = (await trx('core.showtimes').where('id', show.id).first('sales_capacity'))
      .sales_capacity;
    assert.ok(capacity >= 3);

    const service = createBookingService(trx, async () => {});
    const combo = await createComboRepository(trx).create({
      name: 'Report test combo',
      price: 12000,
    });
    const checkout = async (showtimeId: string, seatIds: string[], quantity = 0) => {
      const owner = { userId: null, sessionHash: randomUUID().replaceAll('-', '').repeat(2) };
      await service.hold(showtimeId, owner, seatIds);
      const { data } = await service.checkout(
        owner,
        {
          showtimeId,
          seatIds,
          contactName: 'Local test guest',
          contactEmail: 'guest@example.com',
          contactPhone: '0901234567',
          combos: quantity ? [{ comboId: combo.id, quantity }] : [],
        },
        randomUUID(),
      );
      return service.pay(data.bookingId, owner);
    };
    const paid = await checkout(
      show.id,
      seats.slice(0, 2).map(({ id }) => id),
      2,
    );
    const cancelled = await checkout(show.id, [seats[2].id]);
    await trx('core.booking_policy').update({
      paid_cancellation_enabled: true,
      refund_percent: 50,
    });

    const app = express();
    app.use(express.json());
    app.use('/api/v1', createBookingOperationsRouter(trx, authenticate, service));
    app.use('/api/v1', createAnalyticsRouter(trx, authenticate));
    app.use('/api/v1', createCheckInRouter(trx, authenticate));
    app.use(errorHandler);
    const api = request(app);
    const adminBookings = '/api/v1/admin/bookings';
    const roster = `/api/v1/cinemas/${CINEMA_A}/showtimes/${show.id}/attendees`;
    const report = '/api/v1/reports/analytics';
    const staff = await bearer('staff');
    const manager = await bearer('manager');

    await api.get(adminBookings).set('Authorization', staff).expect(403);
    await api
      .get(adminBookings)
      .set('Authorization', manager)
      .query({ cinemaId: CINEMA_B })
      .expect(404);
    const cancel = adminBookings + '/' + cancelled.bookingId + '/cancel';
    await api.post(cancel).set('Authorization', manager).expect(403);
    await api.post(cancel).set('Authorization', ADMIN_AUTH).expect(200);
    await api.post(cancel).set('Authorization', ADMIN_AUTH).expect(200);
    const refund = Math.floor(cancelled.totalAmount / 2);
    await trx('core.booking_refunds')
      .where('booking_id', cancelled.bookingId)
      .update({ refunded_at: trx.fn.now() });
    const list = await api
      .get(adminBookings)
      .set('Authorization', manager)
      .query({ showtimeId: show.id, limit: 1 })
      .expect(200);
    assert.equal(list.body.meta.pagination.totalItems, 2);
    assert.equal(list.body.data.length, 1);
    assert.equal(list.body.data[0].contactEmail, undefined);
    assert.ok(paid.code);
    const lookup = await api
      .get(adminBookings)
      .set('Authorization', manager)
      .query({ code: paid.code.toLowerCase(), status: 'paid' })
      .expect(200);
    assert.equal(lookup.body.data[0].bookingId, paid.bookingId);
    const detailPath = adminBookings + '/' + paid.bookingId;
    await api
      .get(detailPath)
      .set('Authorization', await bearer('manager', CINEMA_B))
      .expect(404);
    const detail = await api.get(detailPath).set('Authorization', manager).expect(200);
    assert.equal(detail.body.data.seats.length, 2);
    assert.equal(detail.body.data.combos.length, 1);
    assert.equal(detail.body.data.combos[0].quantity, 2);
    assert.equal(detail.body.data.qrToken, undefined);

    const first = await processTicketEmails(trx, async () => {
      throw new Error('Temporary SMTP failure');
    });
    assert.deepEqual(first, { sent: 0, deferred: 1 });
    assert.deepEqual(
      await processTicketEmails(trx, async () => assert.fail('Retry started prematurely')),
      { sent: 0, deferred: 0 },
    );
    await trx('core.bookings')
      .where('id', paid.bookingId)
      .update({ ticket_retry_at: trx.fn.now() });
    const second = await processTicketEmails(trx, async (payload) => {
      assert.equal(Reflect.get(payload, 'bookingId'), paid.bookingId);
      assert.equal(Reflect.get(payload, 'showtimeId'), show.id);
      assert.equal(Reflect.get(payload, 'qrToken'), paid.qrToken);
      assert.equal(Reflect.get(payload, 'seats').length, 2);
    });
    assert.deepEqual(second, { sent: 1, deferred: 0 });
    assert.deepEqual(await processTicketEmails(trx, async () => assert.fail('Ticket was resent')), {
      sent: 0,
      deferred: 0,
    });

    const scan = () =>
      api
        .post(`/api/v1/cinemas/${CINEMA_A}/showtimes/${show.id}/check-in`)
        .set('Authorization', staff)
        .send({ qrToken: paid.qrToken })
        .expect(200);
    const scanned = await scan();
    const repeated = await scan();
    assert.equal(scanned.body.data.alreadyCheckedIn, false);
    assert.equal(repeated.body.data.alreadyCheckedIn, true);
    assert.equal(scanned.body.data.checkedInAt, repeated.body.data.checkedInAt);
    await api
      .get(roster)
      .set('Authorization', await bearer('staff', CINEMA_B))
      .expect(404);
    const attendees = await api.get(roster).set('Authorization', staff).expect(200);
    assert.equal(attendees.body.data.length, 1);
    assert.equal(attendees.body.data[0].status, 'checked_in');
    assert.equal(attendees.body.data[0].qrToken, undefined);

    const localDate = new Date(startsAt.getTime() + 7 * 3_600_000).toISOString().slice(0, 10);
    const nextDate = new Date(midnight.getTime() + 7 * 3_600_000).toISOString().slice(0, 10);
    const query = { from: localDate, to: localDate, movieId: movie.id };
    const showtimes = createShowtimeRepository(trx);
    const onDate = async (date: string) =>
      (
        await showtimes.list(showtimeQuerySchema.parse({ movieId: movie.id, from: date, to: date }))
      ).items.map(({ id }) => id);
    assert.deepEqual(await onDate(localDate), [show.id]);
    assert.deepEqual(await onDate(nextDate), [otherShow.id]);

    const otherPaid = await checkout(otherShow.id, [otherSeat.id]);
    const prices = await trx('core.seat_prices')
      .where({ format: '2D' })
      .select('seat_type', 'price');
    const seatPrice = (type: string) => {
      const row = prices.find(({ seat_type }) => seat_type === type);
      assert.ok(row);
      return row.price;
    };
    const gross = seats.reduce((total, seat) => total + seatPrice(seat.type), 24_000);
    assert.equal(paid.totalAmount + cancelled.totalAmount, gross);
    assert.equal(otherPaid.totalAmount, seatPrice(otherSeat.type));
    await api.get(report).set('Authorization', staff).query(query).expect(403);
    await api
      .get(report)
      .set('Authorization', manager)
      .query({ ...query, branchId: CINEMA_B })
      .expect(404);
    await api.get(report).set('Authorization', manager).query({ from: localDate }).expect(400);
    const analytics = await api.get(report).set('Authorization', manager).query(query).expect(200);
    const { totals, records, byBranch, timeSeries } = analytics.body.data;
    assert.deepEqual(totals, {
      revenue: gross - refund,
      gross,
      refunded: refund,
      tickets: 3,
      sold: 2,
      capacity,
      occupancy: Math.round(20_000 / capacity) / 100,
      confirmed: 1,
      showtimes: 1,
    });
    assert.equal(records[0].id, show.id);
    assert.equal(byBranch[0].key, CINEMA_A);
    assert.equal(timeSeries[0].key, localDate);
    const empty = await api
      .get(report)
      .set('Authorization', ADMIN_AUTH)
      .query({ ...query, branchId: CINEMA_B })
      .expect(200);
    assert.equal(empty.body.data.totals.showtimes, 0);
    assert.deepEqual(empty.body.data.records, []);
    const both = (
      await api
        .get(report)
        .set('Authorization', ADMIN_AUTH)
        .query({ ...query, to: nextDate })
        .expect(200)
    ).body.data;
    assert.deepEqual(
      both.records.map(({ id, date }: { id: string; date: string }) => [id, date]),
      [
        [otherShow.id, nextDate],
        [show.id, localDate],
      ],
    );
    assert.equal(both.totals.revenue, gross + seatPrice(otherSeat.type) - refund);
    assert.equal(both.totals.tickets, 4);
    assert.equal(both.totals.sold, 3);
    assert.equal(both.totals.confirmed, 2);
    const branchReport = (
      await api
        .get(report)
        .set('Authorization', ADMIN_AUTH)
        .query({ ...query, to: nextDate, branchId: CINEMA_B })
        .expect(200)
    ).body.data;
    assert.deepEqual(
      branchReport.records.map(({ id }: { id: string }) => id),
      [otherShow.id],
    );
    assert.equal(branchReport.totals.revenue, seatPrice(otherSeat.type));
    assert.equal(branchReport.totals.sold, 1);
    throw rollback;
  });
} catch (error) {
  if (error !== rollback) throw error;
  console.log('Local operations, analytics, email retry and check-in passed on PostgreSQL.');
} finally {
  await db.destroy();
}
