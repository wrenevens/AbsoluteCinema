import { randomInt } from 'node:crypto';
import knex from 'knex';
import config from '../knexfile.js';

const venues = [
  { name: 'Absolute Cinema Cầu Giấy', city: 'Ha Noi', address: 'Cầu Giấy, Hà Nội', rooms: 3 },
  { name: 'Absolute Cinema Hà Đông', city: 'Ha Noi', address: 'Hà Đông, Hà Nội', rooms: 4 },
  {
    name: 'Absolute Cinema Thủ Đức',
    city: 'Ho Chi Minh City',
    address: 'Thủ Đức, TP. Hồ Chí Minh',
    rooms: 4,
  },
  {
    name: 'Absolute Cinema Quận 7',
    city: 'Ho Chi Minh City',
    address: 'Quận 7, TP. Hồ Chí Minh',
    rooms: 5,
  },
];
const minute = 60_000;
const hour = 60 * minute;
const dayLength = 24 * hour;
const turnaround = 15 * minute;
const cinemaOffset = 7 * hour;
const formats = ['2D', '3D', 'IMAX'];
const demoId = (value) => '00000000-0000-4000-8000-000000000' + value;
const pick = (items) => items[randomInt(items.length)];

function makeSeats(room, width, height) {
  const seats = [];
  const aisle = Math.ceil(width / 2);
  for (let row = 1; row <= height; row += 1) {
    for (let col = 1; col <= width; col += 1) {
      if (col === aisle) continue;
      const couple =
        row === height &&
        col + 1 <= width &&
        col + 1 !== aisle &&
        (col === 1 || col === width - 1 || randomInt(4) === 0);
      if (couple) {
        seats.push({ auditorium_id: room, row_no: row, col_no: col, type: 'couple' });
        col += 1;
      } else {
        if ((col === 1 || col === width) && randomInt(8) === 0) continue;
        const vip = row >= Math.floor(height / 2) && randomInt(4) === 0;
        seats.push({
          auditorium_id: room,
          row_no: row,
          col_no: col,
          type: vip ? 'vip' : 'regular',
        });
      }
    }
  }
  return seats;
}

async function createDemoRooms(trx) {
  const ids = [];
  let cinemasAdded = 0;
  let roomsAdded = 0;
  for (const [venueIndex, venue] of venues.entries()) {
    const cinemaId = demoId(201 + venueIndex);
    const [cinema] = await trx('core.cinemas')
      .insert({ id: cinemaId, name: venue.name })
      .onConflict('id')
      .ignore()
      .returning('id');
    if (cinema) {
      await trx('core.cinema_details').insert({
        cinema_id: cinemaId,
        city: venue.city,
        address: venue.address,
      });
      cinemasAdded += 1;
    }
    for (let index = 0; index < venue.rooms; index += 1) {
      const roomId = demoId(260 + venueIndex * 10 + index);
      ids.push(roomId);
      const width = randomInt(10, 19);
      const height = randomInt(8, 14);
      const [room] = await trx('core.auditoriums')
        .insert({
          id: roomId,
          cinema_id: cinemaId,
          name: `Phòng ${index + 1}`,
          width,
          height,
        })
        .onConflict('id')
        .ignore()
        .returning('id');
      if (!room) continue;
      await trx('core.seats').insert(makeSeats(roomId, width, height));
      roomsAdded += 1;
    }
  }
  return { ids, cinemasAdded, roomsAdded };
}

function findWindows(room, occupied, opening, closing) {
  const windows = [];
  let cursor = opening;
  for (const block of occupied) {
    const end = block.end + turnaround;
    if (end <= cursor) continue;
    const start = Math.min(block.start - turnaround, closing);
    if (start > cursor) windows.push({ room, cursor, end: start });
    cursor = Math.max(cursor, end);
    if (cursor >= closing) break;
  }
  if (cursor < closing) windows.push({ room, cursor, end: closing });
  return windows;
}

function fits(window, movie, lastStart) {
  return window.cursor < lastStart && window.cursor + movie.duration <= window.end;
}

const db = knex(config);
try {
  const summary = await db.transaction(async (trx) => {
    await trx.raw('select pg_advisory_xact_lock(89411374)');
    const admin = await trx('auth.user_roles').where({ role: 'admin' }).first('user_id');
    const movies = (await trx('core.movie_details').select('movie_id', 'duration_minutes'))
      .map((movie) => ({ id: movie.movie_id, duration: movie.duration_minutes * minute }))
      .sort((left, right) => right.duration - left.duration);
    if (!admin || !movies.length) throw new Error('Seed the local admin and movie catalog first.');

    const { ids, cinemasAdded, roomsAdded } = await createDemoRooms(trx);
    const rooms = await trx('core.auditoriums')
      .whereIn('id', ids)
      .select('id', 'cinema_id')
      .forUpdate();
    const capacityRows = await trx('core.seats as s')
      .join('core.seat_prices as p', 'p.seat_type', 's.type')
      .whereIn('s.auditorium_id', ids)
      .whereNull('s.archived_at')
      .groupBy('s.auditorium_id', 'p.format')
      .select('s.auditorium_id', 'p.format')
      .count({ count: 's.id' });
    const roomsWithPrices = rooms
      .map((room) => ({
        ...room,
        capacities: capacityRows
          .filter((row) => row.auditorium_id === room.id)
          .map(({ format, count }) => ({ format, capacity: Number(count) })),
      }))
      .filter((room) => room.capacities.length);
    if (!roomsWithPrices.length)
      throw new Error('No priced seats are available in the demo rooms.');

    const {
      rows: [clock],
    } = await trx.raw(`
      SELECT (now() AT TIME ZONE 'Asia/Ho_Chi_Minh')::date::text AS today,
        (date_trunc('month', now() AT TIME ZONE 'Asia/Ho_Chi_Minh') + interval '1 month')::date::text AS next_month,
        now() AS now
    `);
    const firstDay = Date.parse(clock.today) - cinemaOffset;
    const nextMonth = Date.parse(clock.next_month) - cinemaOffset;
    const notBefore = Math.ceil((clock.now.getTime() + 5 * minute) / (5 * minute)) * 5 * minute;
    const existing = await trx('core.showtimes')
      .whereIn('auditorium_id', ids)
      .whereNotIn('status', ['draft', 'cancelled'])
      .where('end_time', '>', new Date(firstDay - turnaround))
      .where('start_time', '<', new Date(nextMonth + 2 * hour + turnaround))
      .orderBy('start_time')
      .select('auditorium_id', 'movie_id', 'start_time', 'end_time', 'status');
    const blocks = new Map(ids.map((id) => [id, []]));
    for (const row of existing) {
      blocks.get(row.auditorium_id).push({
        start: row.start_time.getTime(),
        end: row.end_time.getTime(),
      });
    }

    const rows = [];
    const gaps = [];
    for (let day = firstDay; day < nextMonth; day += dayLength) {
      const opening = Math.max(day + 9 * hour, notBefore);
      const lastStart = day + dayLength;
      const closing = lastStart + 2 * hour;
      const windows = roomsWithPrices.flatMap((room) =>
        findWindows(room, blocks.get(room.id), opening, closing),
      );
      const covered = new Set(
        existing
          .filter(
            (row) =>
              row.status === 'on_sale' &&
              row.start_time.getTime() >= opening &&
              row.start_time.getTime() < lastStart,
          )
          .map((row) => row.movie_id),
      );

      function schedule(window, movie) {
        const { room } = window;
        const supported = room.capacities.filter(({ format }) => formats.includes(format));
        const { format, capacity } = pick(supported);
        const start = window.cursor;
        const end = start + movie.duration;
        rows.push({
          cinema_id: room.cinema_id,
          auditorium_id: room.id,
          movie_id: movie.id,
          created_by: admin.user_id,
          format,
          status: 'on_sale',
          start_time: new Date(start),
          end_time: new Date(end),
          sales_capacity: capacity,
        });
        window.cursor = end + turnaround;
        window.lastMovie = movie.id;
        covered.add(movie.id);
      }

      for (const movie of movies) {
        if (covered.has(movie.id)) continue;
        const available = windows.filter((window) => fits(window, movie, lastStart));
        if (available.length) schedule(pick(available), movie);
      }
      for (const window of windows) {
        for (;;) {
          const available = movies.filter((movie) => fits(window, movie, lastStart));
          if (!available.length) break;
          const different = available.filter((movie) => movie.id !== window.lastMovie);
          schedule(window, pick(different.length ? different : available));
        }
      }
      if (covered.size < movies.length) {
        const date = new Date(day + cinemaOffset).toISOString().slice(0, 10);
        gaps.push(`${date}: ${movies.length - covered.size} film(s) lacked a slot`);
      }
    }
    if (rows.length) await trx.batchInsert('core.showtimes', rows, 250);
    return { cinemasAdded, roomsAdded, showsAdded: rows.length, from: clock.today, gaps };
  });
  console.log(JSON.stringify(summary));
} finally {
  await db.destroy();
}
