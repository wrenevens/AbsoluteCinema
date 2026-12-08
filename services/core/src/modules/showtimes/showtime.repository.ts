import type { Knex } from 'knex';
import type { ShowtimeQuery } from './showtime.schemas.js';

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
};

const timeZone = 'Asia/Ho_Chi_Minh';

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

export function createShowtimeRepository(db: Knex) {
  const onSale = () =>
    db<ShowtimeRow>('core.showtimes')
      .where('status', 'on_sale')
      .where('start_time', '>', db.fn.now());

  return {
    async list(query: ShowtimeQuery) {
      const base = onSale();
      if (query.cinemaId) base.where('cinema_id', query.cinemaId);
      if (query.movieId) base.where('movie_id', query.movieId);
      if (query.format) base.where('format', query.format);
      if (query.from)
        base.whereRaw('start_time >= (?::date::timestamp AT TIME ZONE ?)', [query.from, timeZone]);
      if (query.to)
        base.whereRaw('start_time < ((?::date + 1)::timestamp AT TIME ZONE ?)', [
          query.to,
          timeZone,
        ]);
      if (query.timeFrom)
        base.whereRaw('(start_time AT TIME ZONE ?)::time >= ?::time', [timeZone, query.timeFrom]);
      if (query.timeTo)
        base.whereRaw("date_trunc('minute', start_time AT TIME ZONE ?)::time <= ?::time", [
          timeZone,
          query.timeTo,
        ]);
      const count = await base.clone().count<{ count: string }[]>({ count: '*' }).first();
      const rows = await base
        .select('*')
        .orderBy('start_time')
        .orderBy('id')
        .limit(query.limit)
        .offset((query.page - 1) * query.limit);
      return { items: rows.map(showtimeDto), totalItems: Number(count?.count ?? 0) };
    },
    async findById(id: string) {
      const row = await onSale().where({ id }).first();
      return row ? showtimeDto(row) : null;
    },
    async seats(id: string) {
      return db.transaction(
        async (trx) => {
          const room = await trx('core.showtimes as st')
            .join('core.auditoriums as a', 'a.id', 'st.auditorium_id')
            .where('st.id', id)
            .where('st.status', 'on_sale')
            .where('st.start_time', '>', trx.fn.now())
            .first<{ auditoriumId: string; width: number; height: number }>(
              'a.id as auditoriumId',
              'a.width',
              'a.height',
            );
          if (!room) return null;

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
            .where('s.auditorium_id', room.auditoriumId)
            .whereNull('s.archived_at')
            .select(
              's.id as seatId',
              's.row_no as rowNo',
              's.col_no as colNo',
              's.type',
              trx.raw(`CASE
              WHEN b.status IN ('paid', 'checked_in') THEN 'sold'
              WHEN h.expires_at > now() OR (b.status = 'pending' AND (b.hold_expires_at > now() OR EXISTS (
                SELECT 1 FROM core.booking_payments bp WHERE bp.booking_id=b.id AND bp.status IN ('requested','pending','reconciliation_pending')
              ))) THEN 'held'
              ELSE 'available'
            END AS status`),
            )
            .orderBy('s.row_no')
            .orderBy('s.col_no');
          return { ...room, seats };
        },
        { isolationLevel: 'repeatable read', readOnly: true },
      );
    },
  };
}
export type ShowtimeRepository = ReturnType<typeof createShowtimeRepository>;
