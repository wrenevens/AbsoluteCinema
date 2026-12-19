import type { Knex } from 'knex';
import { ApiError } from '../../http/errors.js';
import { expireShowtimeBookings } from '../bookings/booking.repository.js';
import { showtimeDto, type ShowtimeRow } from './showtime.repository.js';
import type { ShowtimeSchedule, ShowtimeTransition } from './showtime.schemas.js';

const previousStatuses = {
  scheduled: 'draft',
  on_sale: 'scheduled',
  started: 'on_sale',
  completed: 'started',
} as const;
const cancellableStatuses = ['draft', 'scheduled', 'on_sale'];

function schedule(input: ShowtimeSchedule) {
  return {
    auditorium_id: input.auditoriumId,
    movie_id: input.movieId,
    start_time: new Date(input.startsAt),
    end_time: new Date(input.endsAt),
    format: input.format,
  };
}

function notFound() {
  return new ApiError(404, 'RESOURCE_NOT_FOUND', 'Showtime or related resource not found.');
}

async function requireScheduleResources(trx: Knex, cinemaId: string, input: ShowtimeSchedule) {
  const room = await trx('core.auditoriums')
    .where({ id: input.auditoriumId, cinema_id: cinemaId })
    .forKeyShare()
    .first('id');
  const movie = await trx('core.movies').where({ id: input.movieId }).forKeyShare().first('id');
  if (!room || !movie) throw notFound();
}

async function lockAuditoriumSchedules(trx: Knex, cinemaId: string, auditoriumIds: string[]) {
  // Serialize writers before they enter or change entries in the GiST exclusion index.
  await trx('core.auditoriums')
    .where({ cinema_id: cinemaId })
    .whereIn('id', auditoriumIds)
    .orderBy('id')
    .forNoKeyUpdate()
    .select('id');
}

export function createShowtimeOperations(db: Knex) {
  const showtimes = (conn: Knex, cinemaId: string) =>
    conn<ShowtimeRow>('core.showtimes').where({ cinema_id: cinemaId });

  return {
    async list(cinemaId: string, page: number, limit: number, forCheckIn = false) {
      const base = showtimes(db, cinemaId);
      if (forCheckIn) base.whereIn('status', ['on_sale', 'started', 'completed']);
      const count = await base.clone().count<{ count: string }[]>({ count: '*' }).first();
      const rows = await base
        .select('*')
        .orderBy('start_time', 'desc')
        .orderBy('id')
        .limit(limit)
        .offset((page - 1) * limit);
      return { items: rows.map(showtimeDto), totalItems: Number(count?.count ?? 0) };
    },
    async create(cinemaId: string, userId: string, input: ShowtimeSchedule) {
      return db.transaction(async (trx) => {
        await requireScheduleResources(trx, cinemaId, input);
        const [row] = await trx<ShowtimeRow>('core.showtimes')
          .insert({
            cinema_id: cinemaId,
            created_by: userId,
            ...schedule(input),
          })
          .returning('*');
        return showtimeDto(row);
      });
    },
    async reschedule(cinemaId: string, id: string, input: ShowtimeSchedule) {
      return db.transaction(async (trx) => {
        const current = await showtimes(trx, cinemaId).where({ id }).forUpdate().first();
        if (!current) throw notFound();
        if (current.status !== 'draft' && current.status !== 'scheduled') {
          throw new ApiError(
            409,
            'INVALID_STATUS_TRANSITION',
            'Only draft or scheduled showtimes can be edited.',
          );
        }
        if (current.status === 'scheduled') {
          const rooms = current.auditorium_id
            ? [current.auditorium_id, input.auditoriumId]
            : [input.auditoriumId];
          await lockAuditoriumSchedules(trx, cinemaId, rooms);
        }
        await requireScheduleResources(trx, cinemaId, input);
        const [row] = await showtimes(trx, cinemaId)
          .where({ id })
          .update(schedule(input))
          .returning('*');
        return showtimeDto(row);
      });
    },
    async transition(cinemaId: string, id: string, status: ShowtimeTransition) {
      return db.transaction(async (trx) => {
        const current = await showtimes(trx, cinemaId).where({ id }).forUpdate().first();
        if (!current) throw notFound();
        if (current.status === status) return showtimeDto(current);
        const cancelling = status === 'cancelled';
        const allowed = cancelling
          ? cancellableStatuses.includes(current.status)
          : current.status === previousStatuses[status] && Boolean(current.auditorium_id);
        if (!allowed) {
          throw new ApiError(
            409,
            'INVALID_STATUS_TRANSITION',
            'Showtime cannot move to this status.',
          );
        }
        if (cancelling) {
          // Hold, checkout and payment take the same showtime lock before changing bookings.
          const [{ now }] = await trx.select<{ now: Date }[]>(trx.raw('clock_timestamp() as now'));
          await expireShowtimeBookings(trx, id, now);
          const activeBooking = await trx('core.bookings')
            .where({ showtime_id: id })
            .whereIn('status', ['pending', 'paid', 'checked_in'])
            .first('id');
          if (activeBooking) {
            throw new ApiError(
              409,
              'SHOWTIME_HAS_ACTIVE_BOOKINGS',
              'Resolve all active bookings before cancelling the showtime.',
            );
          }
          if (current.auditorium_id && current.status !== 'draft') {
            await lockAuditoriumSchedules(trx, cinemaId, [current.auditorium_id]);
          }
          await trx('core.seat_holds').where({ showtime_id: id }).del();
        }
        let salesCapacity = current.sales_capacity;
        if (status === 'scheduled' && current.auditorium_id) {
          await lockAuditoriumSchedules(trx, cinemaId, [current.auditorium_id]);
        }
        if (status === 'on_sale') {
          await trx('core.auditoriums')
            .where({ id: current.auditorium_id })
            .forUpdate()
            .first('id');
          const seats = await trx('core.seats as s')
            .join('core.seat_prices as p', 'p.seat_type', 's.type')
            .where({ 's.auditorium_id': current.auditorium_id, 'p.format': current.format })
            .whereNull('s.archived_at')
            .count<{ count: string }[]>('s.id as count')
            .first();
          salesCapacity = Number(seats?.count ?? 0);
          if (!salesCapacity || current.start_time.getTime() <= Date.now()) {
            throw new ApiError(
              409,
              'INVALID_STATUS_TRANSITION',
              'Sales require a future showtime and at least one priced seat.',
            );
          }
        }
        const [row] = await showtimes(trx, cinemaId)
          .where({ id })
          .update({ status, sales_capacity: salesCapacity })
          .returning('*');
        return showtimeDto(row);
      });
    },
  };
}
export type ShowtimeOperations = ReturnType<typeof createShowtimeOperations>;
