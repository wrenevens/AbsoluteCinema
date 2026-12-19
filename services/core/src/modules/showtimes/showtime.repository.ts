import type { Knex } from 'knex';
import type { ShowtimeFilters, ShowtimeQuery } from './showtime.schemas.js';

export type ShowtimeRow = {
  id: string;
  cinema_id: string;
  auditorium_id: string | null;
  movie_id: string;
  created_by: string;
  start_time: Date;
  end_time: Date;
  format: '2D' | '3D' | 'IMAX';
  status: 'draft' | 'scheduled' | 'on_sale' | 'started' | 'completed' | 'cancelled';
  sales_capacity: number | null;
};

const timeZone = 'Asia/Ho_Chi_Minh';

export function filterShowtimeSchedule(base: Knex.QueryBuilder, filters: ShowtimeFilters) {
  const { cinemaId, city, format, from, to, timeFrom, timeTo } = filters;
  if (cinemaId) base.where('st.cinema_id', cinemaId);
  if (city) base.whereRaw('btrim(cd.city) = ?', [city]);
  if (format) base.where('st.format', format);
  if (from) base.whereRaw('st.start_time >= (?::date::timestamp AT TIME ZONE ?)', [from, timeZone]);
  if (to)
    base.whereRaw('st.start_time < ((?::date + 1)::timestamp AT TIME ZONE ?)', [to, timeZone]);
  if (timeFrom)
    base.whereRaw('(st.start_time AT TIME ZONE ?)::time >= ?::time', [timeZone, timeFrom]);
  if (timeTo)
    base.whereRaw("date_trunc('minute', st.start_time AT TIME ZONE ?)::time <= ?::time", [
      timeZone,
      timeTo,
    ]);
}
type PublicShowtimeRow = ShowtimeRow & {
  cinema_name: string;
  city: string | null;
  movie_title: string;
  auditorium_name: string;
  width: number;
  height: number;
};
type SeatViewer = { sessionHash: string; userId: string | null };

export function showtimeDto(row: ShowtimeRow) {
  return {
    id: row.id,
    cinemaId: row.cinema_id,
    auditoriumId: row.auditorium_id,
    movieId: row.movie_id,
    startsAt: row.start_time.toISOString(),
    endsAt: row.end_time.toISOString(),
    format: row.format,
    status: row.status,
  };
}

function publicShowtimeDto(row: PublicShowtimeRow, canSelect = true) {
  return {
    ...showtimeDto(row),
    movieTitle: row.movie_title,
    cinemaName: row.cinema_name,
    city: row.city,
    auditoriumName: row.auditorium_name,
    width: row.width,
    height: row.height,
    canSelect,
  };
}

export function createShowtimeRepository(db: Knex) {
  const publicShowtimes = (connection: Knex = db) =>
    connection('core.showtimes as st')
      .join('core.cinemas as c', 'c.id', 'st.cinema_id')
      .leftJoin('core.cinema_details as cd', 'cd.cinema_id', 'c.id')
      .join('core.movies as m', 'm.id', 'st.movie_id')
      .join('core.auditoriums as a', 'a.id', 'st.auditorium_id');
  const onSale = (connection: Knex = db) =>
    publicShowtimes(connection)
      .where('st.status', 'on_sale')
      .where('st.start_time', '>', connection.fn.now());
  const publicColumns = [
    'st.*',
    'c.name as cinema_name',
    'cd.city',
    'm.title as movie_title',
    'a.name as auditorium_name',
    'a.width',
    'a.height',
  ];

  return {
    async list(query: ShowtimeQuery, search?: string) {
      const history = query.historyDate;
      const base = history
        ? publicShowtimes()
            .whereIn('st.status', ['on_sale', 'started', 'completed'])
            .where('st.start_time', '<=', db.fn.now())
        : onSale();
      if (search) {
        const pattern = '%' + search.replace(/[\\%_]/g, '\\$&') + '%';
        base.where((builder) => {
          builder
            .whereILike('m.title', pattern)
            .orWhereILike('c.name', pattern)
            .orWhereILike('cd.city', pattern);
        });
      }
      if (query.movieId) base.where('st.movie_id', query.movieId);
      filterShowtimeSchedule(base, {
        ...query,
        from: history ?? query.from,
        to: history ?? query.to,
      });
      const count = await base.clone().count<{ count: string }[]>({ count: '*' }).first();
      const rows = await base
        .select<PublicShowtimeRow[]>(publicColumns)
        .orderBy('st.start_time')
        .orderBy('st.id')
        .limit(query.limit)
        .offset((query.page - 1) * query.limit);
      return {
        items: rows.map((row) => publicShowtimeDto(row, !history)),
        totalItems: Number(count?.count ?? 0),
      };
    },
    async findById(id: string) {
      const row = await onSale().where('st.id', id).first<PublicShowtimeRow>(publicColumns);
      return row ? publicShowtimeDto(row) : null;
    },
    async seats(id: string, viewer?: SeatViewer) {
      return db.transaction(
        async (trx) => {
          const room = await onSale(trx)
            .where('st.id', id)
            .first<PublicShowtimeRow & { server_time: Date }>(
              ...publicColumns,
              trx.raw('now() as server_time'),
            );
          if (!room?.auditorium_id) return null;

          const seats = await trx('core.seats as s')
            .leftJoin('core.seat_holds as h', function () {
              this.on('h.seat_id', '=', 's.id').andOnVal('h.showtime_id', '=', id);
            })
            .leftJoin('core.booking_seats as bs', function () {
              this.on('bs.seat_id', '=', 's.id')
                .andOnVal('bs.showtime_id', '=', id)
                .andOnVal('bs.active', '=', true);
            })
            .leftJoin('core.bookings as b', 'b.id', 'bs.booking_id')
            .leftJoin('core.booking_payments as pay', 'pay.booking_id', 'b.id')
            .leftJoin('core.seat_prices as p', function () {
              this.on('p.seat_type', '=', 's.type').andOnVal('p.format', '=', room.format);
            })
            .where('s.auditorium_id', room.auditorium_id)
            .whereNull('s.archived_at')
            .select(
              's.id as seatId',
              's.row_no as rowNo',
              's.col_no as colNo',
              's.type',
              'p.price',
              trx.raw(
                `CASE WHEN b.id IS NULL AND h.expires_at > now()
                AND h.session_token_hash = ? AND h.user_id IS NOT DISTINCT FROM ?::uuid
                THEN h.expires_at ELSE NULL END AS "heldUntil"`,
                [viewer?.sessionHash ?? null, viewer?.userId ?? null],
              ),
              trx.raw(`CASE
              WHEN b.status IN ('paid', 'checked_in') THEN 'sold'
              WHEN h.expires_at > now() OR (b.status = 'pending' AND (b.hold_expires_at > now()
                OR pay.status IN ('requested', 'pending', 'reconciliation_pending'))) THEN 'held'
              ELSE 'available'
            END AS status`),
              trx.raw(`CASE
              WHEN b.status IN ('paid', 'checked_in') THEN NULL
              WHEN h.expires_at > now() THEN h.expires_at
              WHEN b.status = 'pending' AND b.hold_expires_at > now()
                AND (pay.status IS NULL OR pay.status NOT IN ('requested', 'pending', 'reconciliation_pending'))
                THEN b.hold_expires_at
              ELSE NULL
            END AS "stateChangesAt"`),
            )
            .orderBy('s.row_no')
            .orderBy('s.col_no');
          const nextChangeAt = seats.reduce(
            (earliest, seat) =>
              seat.stateChangesAt
                ? Math.min(earliest, new Date(seat.stateChangesAt).getTime())
                : earliest,
            room.start_time.getTime(),
          );
          return {
            ...publicShowtimeDto(room),
            auditoriumId: room.auditorium_id,
            serverTime: room.server_time.toISOString(),
            nextChangeAt: new Date(nextChangeAt).toISOString(),
            seats: seats.map(({ stateChangesAt: _stateChangesAt, ...seat }) => seat),
          };
        },
        { isolationLevel: 'repeatable read', readOnly: true },
      );
    },
  };
}
export type ShowtimeRepository = ReturnType<typeof createShowtimeRepository>;
