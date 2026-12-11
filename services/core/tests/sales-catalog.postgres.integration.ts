import assert from 'node:assert/strict';
import express from 'express';
import request from 'supertest';
import { errorHandler } from '../src/http/errors.js';
import { createCheckInRouter } from '../src/modules/tickets/check-in.router.js';
import { db } from '../src/db.js';
import { createComboRepository } from '../src/modules/combos/combo.repository.js';
import { createShowtimeOperations } from '../src/modules/showtimes/showtime.operations.js';
import { createShowtimeRepository } from '../src/modules/showtimes/showtime.repository.js';
import { showtimeQuerySchema } from '../src/modules/showtimes/showtime.schemas.js';

const rollback = new Error('Roll back test fixtures');
try {
  await db.transaction(async (trx) => {
    const combos = createComboRepository(trx);
    const combo = await combos.create({
      name: 'Test 100% combo',
      price: 12000,
      description: 'Original',
    });
    const query = { page: 1, limit: 20, sortBy: 'name', sortOrder: 'asc', search: '100%' } as const;
    assert.ok((await combos.list(query)).items.some((item) => item.id === combo.id));
    assert.equal(
      (await combos.update(combo.id, { description: null, price: 14000 }))?.price,
      14000,
    );
    assert.equal(
      (await combos.update(combo.id, { imageUrl: 'https://example.com/poster.jpg' }))?.description,
      null,
    );
    assert.equal(await combos.archive(combo.id), true);
    assert.equal(await combos.archive(combo.id), false);
    assert.ok(!(await combos.list(query)).items.some((item) => item.id === combo.id));

    const room = await trx('core.auditoriums as a')
      .join('core.seats as s', 's.auditorium_id', 'a.id')
      .whereNull('s.archived_at')
      .first('a.id', 'a.cinema_id', 's.id as seat_id');
    const movie = await trx('core.movies').first('id');
    const actor = await trx('core.users').first('id');
    assert.ok(room && movie && actor, 'Seed the local Core database before running this check.');
    const startsAt = new Date(Date.now() + 30 * 86400000);
    startsAt.setUTCHours(17, 30, 30, 0);
    const endsAt = new Date(startsAt.getTime() + 7200000);
    const ops = createShowtimeOperations(trx);
    const schedule = {
      auditoriumId: room.id,
      movieId: movie.id,
      startsAt: startsAt.toISOString(),
      endsAt: endsAt.toISOString(),
      format: '2D',
    } as const;
    const showtime = await ops.create(room.cinema_id, actor.id, schedule);
    assert.equal(showtime.status, 'draft');
    await assert.rejects(ops.transition(room.cinema_id, showtime.id, 'on_sale'), {
      code: 'INVALID_STATUS_TRANSITION',
    });
    assert.equal(
      (await ops.transition(room.cinema_id, showtime.id, 'scheduled')).status,
      'scheduled',
    );
    const overlapping = await ops.create(room.cinema_id, actor.id, schedule);
    await assert.rejects(ops.transition(room.cinema_id, overlapping.id, 'scheduled'), {
      code: '23P01',
    });
    assert.equal((await ops.transition(room.cinema_id, showtime.id, 'on_sale')).status, 'on_sale');
    assert.equal((await ops.transition(room.cinema_id, showtime.id, 'on_sale')).status, 'on_sale');
    await assert.rejects(ops.reschedule(room.cinema_id, showtime.id, schedule), {
      code: 'INVALID_STATUS_TRANSITION',
    });
    const localDate = new Date(startsAt.getTime() + 7 * 3600000).toISOString().slice(0, 10);
    const showtimes = createShowtimeRepository(trx);
    const list = await showtimes.list(
      showtimeQuerySchema.parse({
        movieId: movie.id,
        cinemaId: room.cinema_id,
        format: '2D',
        from: localDate,
        to: localDate,
        timeFrom: '00:30',
        timeTo: '00:30',
      }),
    );
    assert.ok(list.items.some((item) => item.id === showtime.id));
    assert.equal((await showtimes.findById(showtime.id))?.startsAt, startsAt.toISOString());
    const readSeat = async () =>
      (await showtimes.seats(showtime.id))?.seats.find((seat) => seat.seatId === room.seat_id);
    assert.equal((await readSeat())?.status, 'available');
    await trx('core.seat_holds').insert({
      showtime_id: showtime.id,
      seat_id: room.seat_id,
      session_token_hash: 'a'.repeat(64),
      expires_at: trx.raw("now() + interval '1 minute'"),
    });
    assert.equal((await readSeat())?.status, 'held');
    await trx('core.seat_holds').where({ showtime_id: showtime.id }).del();
    const [booking] = await trx('core.bookings')
      .insert({
        showtime_id: showtime.id,
        cinema_id: room.cinema_id,
        code: 'G000000001',
        qr_token: 'b'.repeat(64),
        contact_name: 'Test',
        contact_email: 'test@example.com',
        total_amount: 10000,
        status: 'paid',
        paid_at: trx.fn.now(),
        hold_expires_at: trx.raw("now() + interval '1 minute'"),
      })
      .returning('id');
    await trx('core.booking_seats').insert({
      showtime_id: showtime.id,
      seat_id: room.seat_id,
      booking_id: booking.id,
      price: 10000,
    });
    assert.equal((await readSeat())?.status, 'sold');
    const app = express();
    app.use(express.json());
    app.use(
      createCheckInRouter(trx, (req, _res, next) => {
        req.user = { id: actor.id, role: 'staff', cinemaId: room.cinema_id };
        next();
      }),
    );
    app.use(errorHandler);
    const scan = '/cinemas/' + room.cinema_id + '/showtimes/' + showtime.id + '/check-in';
    await request(app)
      .post(scan)
      .send({ qrToken: 'c'.repeat(64) })
      .expect(404);
    const scanned = await request(app)
      .post(scan)
      .send({ qrToken: 'b'.repeat(64) })
      .expect(200);
    assert.equal(scanned.body.data.status, 'checked_in');
    assert.equal(scanned.body.data.alreadyCheckedIn, false);
    const retry = await request(app)
      .post(scan)
      .send({ qrToken: 'b'.repeat(64) })
      .expect(200);
    assert.equal(retry.body.data.alreadyCheckedIn, true);
    assert.equal(retry.body.data.checkedInAt, scanned.body.data.checkedInAt);
    await request(app)
      .post(scan.replace(room.cinema_id, '00000000-0000-4000-8000-000000000099'))
      .send({ qrToken: 'b'.repeat(64) })
      .expect(404);
    await trx('core.showtimes').where({ id: showtime.id }).update({ status: 'scheduled' });
    assert.equal(await showtimes.seats(showtime.id), null);
    const past = new Date(Date.now() - 14 * 86_400_000);
    const historyDate = new Date(past.getTime() + 7 * 3_600_000).toISOString().slice(0, 10);
    await trx('core.showtimes')
      .where({ id: showtime.id })
      .update({
        start_time: past,
        end_time: new Date(past.getTime() + 7_200_000),
      });
    const historyQuery = showtimeQuerySchema.parse({ historyDate, cinemaId: room.cinema_id });
    assert.ok(!(await showtimes.list(historyQuery)).items.some(({ id }) => id === showtime.id));
    await trx('core.showtimes').where({ id: showtime.id }).update({ status: 'completed' });
    const historical = (await showtimes.list(historyQuery)).items.find(
      ({ id }) => id === showtime.id,
    );
    assert.equal(historical?.canSelect, false);
    assert.equal(await showtimes.findById(showtime.id), null);
    assert.equal(await showtimes.seats(showtime.id), null);
    throw rollback;
  });
} catch (error) {
  if (error !== rollback) throw error;
  console.log('PostgreSQL combo and showtime smoke checks passed.');
} finally {
  await db.destroy();
}
