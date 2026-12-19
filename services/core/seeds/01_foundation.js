// Demo catalog and upcoming showtimes for local walkthroughs.
// Safe to re-run: rows are deleted in foreign-key-safe order first.

import bcrypt from 'bcryptjs';
import dotenv from 'dotenv';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { populateDemoCatalog } from '../scripts/demo-catalog.js';

const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../..');
dotenv.config({ path: path.join(repoRoot, '.env') });

const IDS = {
  adminUser: '00000000-0000-4000-8000-000000000001',
  managerUser: '00000000-0000-4000-8000-000000000002',
  staffUser: '00000000-0000-4000-8000-000000000003',
  customerUser: '00000000-0000-4000-8000-000000000004',
  cinemaA: '00000000-0000-4000-8000-000000000010',
  cinemaB: '00000000-0000-4000-8000-000000000011',
  auditoriumA1: '00000000-0000-4000-8000-000000000020',
  auditoriumA2: '00000000-0000-4000-8000-000000000021',
  auditoriumB1: '00000000-0000-4000-8000-000000000022',
  movie1: '00000000-0000-4000-8000-000000000030',
  movie2: '00000000-0000-4000-8000-000000000031',
  movie3: '00000000-0000-4000-8000-000000000032',
  combo1: '00000000-0000-4000-8000-000000000040',
  combo2: '00000000-0000-4000-8000-000000000041',
};

const GENRES = [
  ['00000000-0000-4000-8000-000000000050', 'Action'],
  ['00000000-0000-4000-8000-000000000051', 'Drama'],
  ['00000000-0000-4000-8000-000000000052', 'Sci-Fi'],
  ['00000000-0000-4000-8000-000000000053', 'Comedy'],
  ['00000000-0000-4000-8000-000000000054', 'Horror'],
  ['00000000-0000-4000-8000-000000000055', 'Animation'],
];

// One couple seat occupies (1, width - 1) and (1, width); skip both cells
// in the regular grid so the gist exclusion constraint is satisfied.
function buildSeats(auditoriumId, width, height) {
  const seats = [];
  for (let row = 1; row <= height; row += 1) {
    for (let col = 1; col <= width; col += 1) {
      if (row === 1 && col >= width - 1) continue;
      seats.push({
        auditorium_id: auditoriumId,
        row_no: row,
        col_no: col,
        type: row >= height - 1 ? 'vip' : 'regular',
      });
    }
  }
  seats.push({ auditorium_id: auditoriumId, row_no: 1, col_no: width - 1, type: 'couple' });
  return seats;
}

export async function seed(knex) {
  const adminEmail = process.env.SEED_ADMIN_EMAIL;
  const adminPassword = process.env.SEED_ADMIN_PASSWORD;
  if (!adminEmail || !adminPassword) {
    throw new Error('SEED_ADMIN_EMAIL and SEED_ADMIN_PASSWORD must be set in .env');
  }
  // Manager, staff and customer demo accounts share one dev-only password.
  const demoPassword = process.env.SEED_DEMO_PASSWORD || adminPassword;
  const demoHash = bcrypt.hashSync(demoPassword, 10);

  await knex.transaction(async (trx) => {
    // Children before parents. Development seed resets data.
    for (const table of [
      'booking_refunds',
      'booking_payments',
      'booking_combos',
      'booking_seats',
      'bookings',
      'seat_holds',
      'showtimes',
      'webhook_events',
    ])
      await trx('core.' + table).del();
    await trx('auth.user_roles').del();
    await trx('auth.refresh_tokens').del();
    await trx('auth.one_time_tokens').del();
    await trx('auth.accounts').del();
    await trx('core.user_profiles').del();
    await trx('core.users').del();
    await trx('core.movie_genres').del();
    await trx('core.movie_details').del();
    await trx('core.movies').del();
    await trx('core.genres').del();
    await trx('core.combo_details').del();
    await trx('core.combos').del();
    await trx('core.seats').del();
    await trx('core.auditoriums').del();
    await trx('core.cinema_details').del();
    await trx('core.cinemas').del();
    await trx('core.seat_prices').del();

    // Demo admin: one account, one admin role (no cinema scope required).
    await trx('core.users').insert({ id: IDS.adminUser });
    await trx('core.user_profiles').insert({
      user_id: IDS.adminUser,
      full_name: 'System Administrator',
    });
    await trx('auth.accounts').insert({
      user_id: IDS.adminUser,
      email: adminEmail.toLowerCase(),
      password_hash: bcrypt.hashSync(adminPassword, 10),
      email_verified_at: trx.raw('now()'),
    });
    await trx('auth.user_roles').insert({ user_id: IDS.adminUser, role: 'admin', cinema_id: null });

    // Cinema -> auditorium -> seat layout.
    await trx('core.cinemas').insert([
      { id: IDS.cinemaA, name: 'Cinema Central' },
      { id: IDS.cinemaB, name: 'Cinema Riverside' },
    ]);
    await trx('core.cinema_details').insert([
      {
        cinema_id: IDS.cinemaA,
        address: '123 Nguyễn Huệ',
        city: 'Ho Chi Minh City',
        phone_number: '028 3820 1234',
      },
      {
        cinema_id: IDS.cinemaB,
        address: '45 Trần Hưng Đạo',
        city: 'Ha Noi',
        phone_number: '024 3820 5678',
      },
    ]);
    await trx('core.auditoriums').insert([
      { id: IDS.auditoriumA1, cinema_id: IDS.cinemaA, name: 'Room 1', width: 12, height: 8 },
      { id: IDS.auditoriumA2, cinema_id: IDS.cinemaA, name: 'Room 2', width: 10, height: 6 },
      { id: IDS.auditoriumB1, cinema_id: IDS.cinemaB, name: 'Room 1', width: 10, height: 6 },
    ]);
    await trx('core.seats').insert([
      ...buildSeats(IDS.auditoriumA1, 12, 8),
      ...buildSeats(IDS.auditoriumA2, 10, 6),
      ...buildSeats(IDS.auditoriumB1, 10, 6),
    ]);

    // Demo accounts for the other roles. Staff and manager are scoped to Cinema Central.
    const demoAccounts = [
      [IDS.managerUser, 'manager@cinema.local', 'Demo Manager', 'manager', IDS.cinemaA],
      [IDS.staffUser, 'staff@cinema.local', 'Demo Staff', 'staff', IDS.cinemaA],
      [IDS.customerUser, 'customer@cinema.local', 'Demo Customer', 'customer', null],
    ];
    await trx('core.users').insert(demoAccounts.map(([id]) => ({ id })));
    await trx('core.user_profiles').insert(
      demoAccounts.map(([id, , fullName]) => ({ user_id: id, full_name: fullName })),
    );
    await trx('auth.accounts').insert(
      demoAccounts.map(([id, email]) => ({
        user_id: id,
        email,
        password_hash: demoHash,
        email_verified_at: trx.raw('now()'),
      })),
    );
    await trx('auth.user_roles').insert(
      demoAccounts.map(([id, , , role, cinemaId]) => ({ user_id: id, role, cinema_id: cinemaId })),
    );

    // Catalog.
    await trx('core.genres').insert(GENRES.map(([id, name]) => ({ id, name })));
    await trx('core.movies').insert([
      { id: IDS.movie1, title: 'Interstellar' },
      { id: IDS.movie2, title: 'Inception' },
      { id: IDS.movie3, title: 'Spider-Man: Across the Spider-Verse' },
    ]);
    await trx('core.movie_details').insert([
      {
        movie_id: IDS.movie1,
        description: 'A team of explorers travels beyond this galaxy.',
        duration_minutes: 169,
        release_date: '2014-11-07',
        score: 8.7, // Demo catalog evaluation.
        age_rating: 'T13',
        director: 'Christopher Nolan',
        actors: 'Matthew McConaughey, Anne Hathaway',
        language: 'English',
        poster_url: 'https://image.tmdb.org/t/p/w500/gEU2QniE6E77NI6lCU6MxlNBvIx.jpg',
      },
      {
        movie_id: IDS.movie2,
        description: 'A thief who steals corporate secrets through dream-sharing.',
        duration_minutes: 148,
        release_date: '2010-07-16',
        score: 8.8,
        age_rating: 'T13',
        director: 'Christopher Nolan',
        actors: 'Leonardo DiCaprio, Joseph Gordon-Levitt',
        language: 'English',
        poster_url: 'https://image.tmdb.org/t/p/w500/oYuLEt3zVCKq57qu2F8dT7NIa6f.jpg',
      },
      {
        movie_id: IDS.movie3,
        description: 'Miles Morales catapults across the Multiverse.',
        duration_minutes: 140,
        release_date: '2023-06-02',
        score: 8.6,
        age_rating: 'P',
        director: 'Joaquim Dos Santos',
        actors: 'Shameik Moore, Hailee Steinfeld',
        language: 'English',
        poster_url: 'https://image.tmdb.org/t/p/w500/8Vt6mWEReuy4Of61Lnj5Xj704m8.jpg',
      },
    ]);
    await trx('core.movie_genres').insert([
      { movie_id: IDS.movie1, genre_id: GENRES[2][0] },
      { movie_id: IDS.movie1, genre_id: GENRES[1][0] },
      { movie_id: IDS.movie2, genre_id: GENRES[1][0] },
      { movie_id: IDS.movie2, genre_id: GENRES[0][0] },
      { movie_id: IDS.movie3, genre_id: GENRES[5][0] },
      { movie_id: IDS.movie3, genre_id: GENRES[0][0] },
    ]);
    await populateDemoCatalog(trx);

    // Pricing and concessions.
    await trx('core.seat_prices').insert([
      ...['2D', '3D', 'IMAX'].flatMap((format) => [
        { format, seat_type: 'regular', price: 85000 },
        { format, seat_type: 'vip', price: 120000 },
        { format, seat_type: 'couple', price: 200000 },
      ]),
    ]);
    await trx('core.combos').insert([
      { id: IDS.combo1, name: 'Popcorn Combo', price: 99000 },
      { id: IDS.combo2, name: 'Family Combo', price: 189000 },
    ]);
    await trx('core.combo_details').insert([
      {
        combo_id: IDS.combo1,
        description: 'Large popcorn + 2 soft drinks',
        image_url:
          'https://images.pexels.com/photos/5332073/pexels-photo-5332073.jpeg?auto=compress&cs=tinysrgb&w=480',
      },
      {
        combo_id: IDS.combo2,
        description: '2 large popcorn + 4 soft drinks',
        image_url:
          'https://images.pexels.com/photos/7234394/pexels-photo-7234394.jpeg?auto=compress&cs=tinysrgb&w=480',
      },
    ]);
    const shows = [
      {
        auditoriumId: IDS.auditoriumA1,
        cinemaId: IDS.cinemaA,
        movieId: IDS.movie1,
        format: '2D',
        hour: 19,
        duration: 169,
      },
      {
        auditoriumId: IDS.auditoriumA2,
        cinemaId: IDS.cinemaA,
        movieId: IDS.movie2,
        format: '3D',
        hour: 18,
        duration: 148,
      },
      {
        auditoriumId: IDS.auditoriumB1,
        cinemaId: IDS.cinemaB,
        movieId: IDS.movie3,
        format: 'IMAX',
        hour: 20,
        duration: 140,
      },
    ];
    const {
      rows: [clock],
    } = await trx.raw("SELECT (now() AT TIME ZONE 'Asia/Ho_Chi_Minh')::date::text AS today");
    const tomorrow = Date.parse(clock.today) + 86_400_000;
    for (const show of shows) {
      const count = await trx('core.seats')
        .where('auditorium_id', show.auditoriumId)
        .count('id as count')
        .first();
      const startsAt = new Date(tomorrow + (show.hour - 7) * 3_600_000);
      await trx('core.showtimes').insert({
        cinema_id: show.cinemaId,
        auditorium_id: show.auditoriumId,
        movie_id: show.movieId,
        created_by: IDS.adminUser,
        status: 'on_sale',
        format: show.format,
        start_time: startsAt,
        end_time: new Date(startsAt.getTime() + show.duration * 60_000),
        sales_capacity: Number(count.count),
      });
    }
  });
}
