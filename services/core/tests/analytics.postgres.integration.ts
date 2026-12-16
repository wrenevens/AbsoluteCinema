import assert from 'node:assert/strict';
import { randomBytes } from 'node:crypto';
import express from 'express';
import request from 'supertest';
import { db } from '../src/db.js';
import { errorHandler } from '../src/http/errors.js';
import {
  analytics,
  errorResponse,
  paginationMeta,
  success,
} from '../src/http/openapi-responses.js';
import { createAnalyticsRouter } from '../src/modules/reports/analytics.router.js';
import { ADMIN_AUTH, authenticate, bearer, CINEMA_A, CINEMA_B } from './helpers/auth.js';

const rollback = new Error('Roll back analytics report fixtures');
const reportPath = '/api/v1/reports/analytics';
const reportResponse = success(analytics, paginationMeta);
const may = '2026-05-31';
const june = '2026-06-01';

try {
  await db.transaction(async (trx) => {
    const operator = await trx('auth.user_roles').where('role', 'admin').first('user_id');
    const combo = await trx('core.combos').first('id');
    assert.ok(operator && combo, 'Seed local cinemas and catalog before running analytics tests.');
    const operatorId = operator.user_id;
    const comboId = combo.id;

    const [movie] = await trx('core.movies')
      .insert({ title: 'Analytics acceptance movie' })
      .returning('id');
    const [roomA, roomB] = await trx('core.auditoriums')
      .insert(
        [CINEMA_A, CINEMA_B].map((cinema_id) => ({
          cinema_id,
          name: 'Analytics acceptance room',
          width: 4,
          height: 2,
        })),
      )
      .returning(['id', 'cinema_id']);
    const seatsA = await trx('core.seats')
      .insert([
        { auditorium_id: roomA.id, row_no: 1, col_no: 1, type: 'couple' },
        { auditorium_id: roomA.id, row_no: 1, col_no: 3, type: 'regular' },
        { auditorium_id: roomA.id, row_no: 1, col_no: 4, type: 'regular' },
        { auditorium_id: roomA.id, row_no: 2, col_no: 1, type: 'regular' },
      ])
      .returning('id');
    const seatsB = await trx('core.seats')
      .insert(
        [1, 2].map((col_no) => ({
          auditorium_id: roomB.id,
          row_no: 1,
          col_no,
          type: 'regular',
        })),
      )
      .returning('id');

    const screening = (
      room: typeof roomA,
      format: '2D' | 'IMAX',
      startsAt: string,
      capacity: number | null,
      status: 'completed' | 'scheduled' = 'completed',
    ) => ({
      auditorium_id: room.id,
      cinema_id: room.cinema_id,
      movie_id: movie.id,
      created_by: operatorId,
      start_time: new Date(startsAt),
      end_time: new Date(Date.parse(startsAt) + 3_600_000),
      sales_capacity: capacity,
      format,
      status,
    });
    const [showA, showB, scheduled, nextDay] = await trx('core.showtimes')
      .insert([
        screening(roomA, '2D', '2026-05-31T16:59:00Z', 20),
        screening(roomB, 'IMAX', '2026-05-31T17:00:00Z', null),
        screening(roomA, '2D', '2026-06-01T06:00:00Z', null, 'scheduled'),
        screening(roomA, '2D', '2026-06-01T17:00:00Z', 20),
      ])
      .returning(['id', 'cinema_id']);
    const createdAt = new Date('2026-05-30T01:00:00Z');
    const cancelledAt = new Date('2026-05-30T10:00:00Z');
    async function addBooking(
      showtime: typeof showA,
      seats: { id: string }[],
      price: number,
      status: 'paid' | 'cancelled' | 'pending' | 'checked_in',
      comboPrice = 0,
    ) {
      const cancelled = status === 'cancelled';
      const checkedIn = status === 'checked_in';
      const [booking] = await trx('core.bookings')
        .insert({
          showtime_id: showtime.id,
          cinema_id: showtime.cinema_id,
          code: randomBytes(5).toString('hex').toUpperCase(),
          qr_token: randomBytes(32).toString('hex'),
          contact_name: 'Report fixture',
          contact_email: 'analytics@example.test',
          total_amount: seats.length * price + comboPrice,
          created_at: createdAt,
          hold_expires_at: new Date(createdAt.getTime() + 5 * 60_000),
          paid_at: status === 'pending' ? null : new Date(createdAt.getTime() + 60_000),
          status,
          cancelled_at: cancelled ? cancelledAt : null,
          cancel_reason: cancelled ? 'customer' : null,
          checked_in_at: checkedIn ? new Date('2026-05-31T16:55:00Z') : null,
          checked_in_by: checkedIn ? operatorId : null,
        })
        .returning('id');
      await trx('core.booking_seats').insert(
        seats.map(({ id }) => ({
          showtime_id: showtime.id,
          booking_id: booking.id,
          seat_id: id,
          price,
          active: !cancelled,
        })),
      );
      if (comboPrice > 0) {
        await trx('core.booking_combos').insert({
          booking_id: booking.id,
          combo_id: comboId,
          quantity: 1,
          unit_price: comboPrice,
        });
      }
      return booking.id;
    }

    await addBooking(showA, [seatsA[0]], 100_000, 'paid', 20_000);
    const pendingRefund = await addBooking(showA, [seatsA[1]], 80_000, 'cancelled');
    const settledRefund = await addBooking(showA, [seatsA[2]], 60_000, 'cancelled');
    await addBooking(showA, [seatsA[3]], 900_000, 'pending');
    await addBooking(showB, seatsB, 50_000, 'checked_in');
    await addBooking(nextDay, [seatsA[0]], 70_000, 'paid');
    await trx('core.booking_refunds').insert([
      { booking_id: pendingRefund, requested_at: cancelledAt, amount: 40_000 },
      {
        booking_id: settledRefund,
        requested_at: cancelledAt,
        amount: 30_000,
        refunded_at: '2026-06-03T00:00:00Z',
      },
    ]);

    const app = express();
    app.use('/api/v1', createAnalyticsRouter(trx, authenticate));
    app.use(errorHandler);
    const api = request(app);
    const query = { range: 'custom', from: may, to: june, movieId: movie.id };
    const manager = await bearer('manager');
    async function readReport(filters = {}, auth = ADMIN_AUTH) {
      const result = await api
        .get(reportPath)
        .set('Authorization', auth)
        .query({ ...query, ...filters })
        .expect('Cache-Control', 'no-store')
        .expect(200);
      reportResponse.parse(result.body);
      return {
        data: analytics.parse(result.body.data),
        pagination: paginationMeta.parse(result.body.meta).pagination,
      };
    }

    const firstPage = await readReport({ page: 1, limit: 2 });
    assert.deepEqual(firstPage.data.totals, {
      showtimes: 3,
      capacity: 22,
      sold: 3,
      tickets: 5,
      confirmed: 2,
      gross: 360_000,
      refunded: 30_000,
      revenue: 330_000,
      occupancy: 13.64,
    });
    assert.deepEqual(
      firstPage.data.records.map(({ id }) => id),
      [scheduled.id, showB.id],
    );
    assert.deepEqual(firstPage.pagination, { page: 1, limit: 2, totalItems: 3, totalPages: 2 });
    const secondPage = await readReport({ page: 2, limit: 2 });
    assert.deepEqual(
      secondPage.data.records.map(({ id }) => id),
      [showA.id],
    );
    assert.deepEqual(secondPage.data.totals, firstPage.data.totals);
    assert.deepEqual(secondPage.data.timeSeries, firstPage.data.timeSeries);
    assert.deepEqual((await readReport({ page: 3, limit: 2 })).data.records, []);

    assert.deepEqual(
      firstPage.data.timeSeries.map(({ key, revenue }) => [key, revenue]),
      [
        [may, 230_000],
        [june, 100_000],
      ],
    );
    assert.deepEqual(
      (await readReport({ granularity: 'week' })).data.timeSeries.map(({ key }) => key),
      ['2026-05-25', june],
    );
    assert.deepEqual(
      (await readReport({ granularity: 'month' })).data.timeSeries.map(({ key }) => key),
      ['2026-05', '2026-06'],
    );
    assert.deepEqual(
      firstPage.data.byMovie.map(({ key, sold }) => [key, sold]),
      [[movie.id, 3]],
    );
    assert.deepEqual(
      firstPage.data.byFormat.map(({ key, sold }) => [key, sold]),
      [
        ['2D', 1],
        ['IMAX', 2],
      ],
    );
    assert.deepEqual(
      (await readReport({ status: 'scheduled' })).data.records.map(({ id, capacity }) => [
        id,
        capacity,
      ]),
      [[scheduled.id, 0]],
    );

    const scoped = (await readReport({ branchId: 'all' }, manager)).data;
    assert.deepEqual(
      scoped.byBranch.map(({ key }) => key),
      [CINEMA_A],
    );
    assert.equal(scoped.totals.revenue, 230_000);
    assert.equal(scoped.totals.sold, 1);
    assert.equal(scoped.totals.occupancy, 5);
    const branchB = (await readReport({ branchId: CINEMA_B, format: 'IMAX' })).data;
    assert.deepEqual(
      branchB.records.map(({ id }) => id),
      [showB.id],
    );
    assert.equal(branchB.totals.occupancy, 100);
    assert.equal(
      (await readReport({ from: '2026-06-02', to: '2026-06-02' })).data.records[0].id,
      nextDay.id,
    );

    const readError = async (auth: string, filters = {}, status = 403) =>
      errorResponse.parse(
        (
          await api
            .get(reportPath)
            .set('Authorization', auth)
            .query({ ...query, ...filters })
            .expect(status)
        ).body,
      ).error.code;
    assert.equal(await readError(manager, { branchId: CINEMA_B }, 404), 'RESOURCE_NOT_FOUND');
    assert.equal(await readError(await bearer('staff')), 'FORBIDDEN');
    assert.equal(await readError(await bearer('customer')), 'FORBIDDEN');
    assert.equal(await readError(await bearer('manager', null)), 'FORBIDDEN');
    errorResponse.parse((await api.get(reportPath).query(query).expect(401)).body);
    assert.equal(await readError(ADMIN_AUTH, { limit: 101 }, 400), 'VALIDATION_ERROR');
    assert.equal(await readError(ADMIN_AUTH, { from: '2025-01-01' }, 400), 'VALIDATION_ERROR');

    throw rollback;
  });
} catch (error) {
  if (error !== rollback) throw error;
} finally {
  await db.destroy();
}
