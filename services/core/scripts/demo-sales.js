import { createHash, randomBytes } from 'node:crypto';

const timeZone = 'Asia/Ho_Chi_Minh';
const historyDays = 365;
const minute = 60_000;
const hour = 60 * minute;
const day = 24 * hour;
const codeAlphabet = '0123456789ABCDEFGHJKMNPQRSTVWXYZ';

// Use one room per seeded cinema, including those added by db:seed:schedule.
const demoRooms = ['020', '022', '260', '270', '280', '290'].map(
  (suffix) => `00000000-0000-4000-8000-000000000${suffix}`,
);

function showtimeId(roomId, date) {
  const hex = createHash('sha256')
    .update(`absolute-cinema/demo-sales/${roomId}/${date}`)
    .digest('hex');
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-8${hex.slice(13, 16)}-a${hex.slice(17, 20)}-${hex.slice(20, 32)}`;
}

async function pricedDemoRooms(trx) {
  const rows = await trx('core.auditoriums as a')
    .join('core.seats as s', 's.auditorium_id', 'a.id')
    .join('core.seat_prices as p', 'p.seat_type', 's.type')
    .whereIn('a.id', demoRooms)
    .whereNull('s.archived_at')
    .select('a.cinema_id', 's.auditorium_id', 's.id as seat_id', 'p.format', 'p.price')
    .orderBy(['a.id', 'p.format', 's.row_no', 's.col_no']);

  return Array.from(Map.groupBy(rows, (row) => row.auditorium_id).values(), (seats) => ({
    cinemaId: seats[0].cinema_id,
    id: seats[0].auditorium_id,
    layouts: Array.from(Map.groupBy(seats, (seat) => seat.format)),
  }));
}

function historicalShows(rooms, movies, admin, today) {
  const shows = [];
  for (let date = today - historyDays * day; date < today; date += day) {
    const dayNumber = date / day;
    for (const [index, room] of rooms.entries()) {
      const [format, seats] = room.layouts[(dayNumber + index) % room.layouts.length];
      const movie = movies[(dayNumber + index * 3) % movies.length];
      const starts = date + (17 + (index % 3) - 7) * hour;
      const id = showtimeId(room.id, new Date(date).toISOString().slice(0, 10));
      const pattern = Number.parseInt(id.slice(0, 8), 16);
      shows.push({
        seats,
        pattern,
        row: {
          id,
          cinema_id: room.cinemaId,
          auditorium_id: room.id,
          movie_id: movie.movie_id,
          created_by: admin,
          created_at: new Date(starts - 7 * day),
          status: 'completed',
          format,
          start_time: new Date(starts),
          end_time: new Date(starts + movie.duration_minutes * minute),
          sales_capacity: seats.length,
        },
      });
    }
  }
  return shows;
}

function historicalSales(shows, combos, admin) {
  const bookings = [];
  const bookingSeats = [];
  const bookingCombos = [];
  const refunds = [];

  for (const { row: show, seats, pattern } of shows) {
    const offset = pattern % seats.length;
    const soldCount = Math.max(1, Math.floor((seats.length * (22 + (pattern % 65))) / 100));
    const sold = [...seats.slice(offset), ...seats.slice(0, offset)].slice(0, soldCount);
    const starts = show.start_time.getTime();
    for (let seatIndex = 0, bookingIndex = 0; seatIndex < sold.length; bookingIndex += 1) {
      const sequence = pattern + bookingIndex;
      const group = sold.slice(seatIndex, seatIndex + 1 + (sequence % 4));
      const combo =
        combos.length > 0 && sequence % 4 === 0
          ? combos[Math.floor(sequence / 4) % combos.length]
          : undefined;
      const total = group.reduce((sum, { price }) => sum + price, combo?.price ?? 0);
      const cancelled = sequence % 19 === 0;
      const checkedIn = !cancelled && sequence % 7 !== 0;
      const created = starts - (12 + (sequence % 72)) * hour;
      const cancellation = cancelled ? new Date(starts - 3 * hour) : null;
      const id = showtimeId(show.id, `booking/${seatIndex}`);

      bookings.push({
        id,
        code: Array.from(randomBytes(10), (byte) => codeAlphabet[byte & 31]).join(''),
        qr_token: randomBytes(32).toString('hex'),
        showtime_id: show.id,
        cinema_id: show.cinema_id,
        contact_name: 'Khách demo',
        contact_email: 'demo-sales@example.test',
        contact_phone: '0900000000',
        total_amount: total,
        status: cancelled ? 'cancelled' : checkedIn ? 'checked_in' : 'paid',
        created_at: new Date(created),
        paid_at: new Date(created + minute),
        hold_expires_at: new Date(created + 5 * minute),
        checked_in_at: checkedIn ? new Date(starts - 10 * minute) : null,
        checked_in_by: checkedIn ? admin : null,
        cancelled_at: cancellation,
        cancel_reason: cancelled ? 'customer' : null,
      });
      for (const seat of group) {
        bookingSeats.push({
          showtime_id: show.id,
          booking_id: id,
          seat_id: seat.seat_id,
          price: seat.price,
          active: !cancelled,
        });
      }
      if (combo) {
        bookingCombos.push({
          booking_id: id,
          combo_id: combo.id,
          quantity: 1,
          unit_price: combo.price,
        });
      }
      if (cancelled) {
        refunds.push({
          booking_id: id,
          amount: total,
          requested_at: cancellation,
          refunded_at: new Date(cancellation.getTime() + 5 * minute),
        });
      }
      seatIndex += group.length;
    }
  }
  return { bookings, bookingSeats, bookingCombos, refunds };
}

export async function populateDemoSales(db) {
  return db.transaction(async (trx) => {
    await trx.raw('select pg_advisory_xact_lock(89411375)');
    const admin = await trx('auth.user_roles')
      .where({ role: 'admin' })
      .orderBy('user_id')
      .first('user_id');
    const movies = await trx('core.movie_details')
      .select('movie_id', 'duration_minutes')
      .orderBy('movie_id');
    const rooms = await pricedDemoRooms(trx);
    if (!admin || !movies.length || !rooms.length) {
      throw new Error('Seed the local admin, movie catalog and demo auditoriums before sales.');
    }
    const combos = await trx('core.combos')
      .whereNull('archived_at')
      .orderBy('id')
      .select('id', 'price');
    const {
      rows: [{ today }],
    } = await trx.raw('select (now() at time zone ?)::date::text as today', [timeZone]);
    const date = Date.parse(today);
    const shows = historicalShows(rooms, movies, admin.user_id, date);
    const summary = {
      from: new Date(date - historyDays * day).toISOString().slice(0, 10),
      to: new Date(date - day).toISOString().slice(0, 10),
      showtimesAdded: 0,
      bookingsAdded: 0,
      refundsAdded: 0,
    };

    for (let offset = 0; offset < shows.length; offset += 100) {
      const batch = shows.slice(offset, offset + 100);
      const inserted = await trx('core.showtimes')
        .insert(batch.map(({ row }) => row))
        .onConflict()
        .ignore()
        .returning('id');
      const insertedIds = new Set(inserted.map(({ id }) => id));
      const { bookings, bookingSeats, bookingCombos, refunds } = historicalSales(
        batch.filter(({ row }) => insertedIds.has(row.id)),
        combos,
        admin.user_id,
      );
      if (bookings.length) {
        await trx.batchInsert('core.bookings', bookings, 250);
        await trx.batchInsert('core.booking_seats', bookingSeats, 500);
      }
      if (bookingCombos.length) await trx.batchInsert('core.booking_combos', bookingCombos, 500);
      if (refunds.length) {
        await trx.batchInsert('core.booking_refunds', refunds, 500);
        // Remove only this batch's synthetic refund events before the outbox worker can see them.
        const demoEvents = refunds.flatMap(({ booking_id: id }) => [
          `refund_requested:${id}`,
          `refund_completed:${id}`,
        ]);
        await trx('core.notification_outbox').whereIn('event_key', demoEvents).del();
      }
      summary.showtimesAdded += insertedIds.size;
      summary.bookingsAdded += bookings.length;
      summary.refundsAdded += refunds.length;
    }
    return summary;
  });
}
