import type { Knex } from 'knex';
import { unsettledPaymentStatuses } from './bank-payment.schemas.js';
import type { BookingContactProof } from './booking.schemas.js';
import { cancellationDeadline, readBookingPolicy } from './policy.js';

export async function expireShowtimeBookings(db: Knex, showtimeId: string, now: Date) {
  await db('core.seat_holds')
    .where({ showtime_id: showtimeId })
    .where('expires_at', '<=', now)
    .del();
  const expired = await db('core.bookings')
    .where({ showtime_id: showtimeId, status: 'pending' })
    .where('hold_expires_at', '<=', now)
    .whereNotExists(
      db('core.booking_payments')
        .select(db.raw('1'))
        .where('booking_id', db.ref('core.bookings.id'))
        .whereIn('status', unsettledPaymentStatuses),
    )
    .update({ status: 'expired' })
    .returning('id');
  if (expired.length)
    await db('core.booking_seats')
      .whereIn(
        'booking_id',
        expired.map(({ id }) => id),
      )
      .update({ active: false });
}

type ReceiptRow = {
  id: string;
  bookingCode: string | null;
  movieTitle: string;
  posterUrl: string | null;
  cinemaName: string;
  auditoriumName: string | null;
  startsAt: Date;
  endsAt: Date;
  serverTime: Date;
  totalAmount: number;
  status: string;
  showtimeStatus: string;
  holdExpiresAt: Date;
  cancelRequested: boolean;
  ticketStatus: 'pending' | 'valid' | 'expired' | 'cancelled';
  paymentStatus: 'pending' | 'paid' | 'unconfirmed' | 'reconciling';
  refundStatus: 'pending' | 'refunded' | null;
  seats: { rowNo: number; colNo: number }[];
  combos: { name: string; quantity: number }[];
};

function bookingDetails(db: Knex) {
  return db('core.bookings as b')
    .join('core.showtimes as st', 'st.id', 'b.showtime_id')
    .join('core.movies as m', 'm.id', 'st.movie_id')
    .leftJoin('core.movie_details as md', 'md.movie_id', 'm.id')
    .join('core.cinemas as c', 'c.id', 'b.cinema_id')
    .leftJoin('core.auditoriums as a', 'a.id', 'st.auditorium_id')
    .leftJoin('core.booking_refunds as r', 'r.booking_id', 'b.id')
    .leftJoin('core.booking_payments as pay', 'pay.booking_id', 'b.id')
    .select<ReceiptRow[]>({
      id: 'b.id',
      movieTitle: 'm.title',
      posterUrl: 'md.poster_url',
      cinemaName: 'c.name',
      auditoriumName: 'a.name',
      startsAt: 'st.start_time',
      endsAt: 'st.end_time',
      totalAmount: 'b.total_amount',
      status: 'b.status',
      showtimeStatus: 'st.status',
      holdExpiresAt: 'b.hold_expires_at',
    })
    .select(
      db.raw(`
      case when b.paid_at is not null then b.code end as "bookingCode",
      statement_timestamp() as "serverTime",
      coalesce(pay.cancel_requested, false) as "cancelRequested",
      case
        when b.status = 'cancelled' or st.status = 'cancelled' then 'cancelled'
        when b.status in ('paid', 'checked_in') and st.end_time <= statement_timestamp() then 'expired'
        when b.status in ('paid', 'checked_in') then 'valid'
        when b.status = 'pending' and pay.status in ('requested', 'pending', 'reconciliation_pending') then 'pending'
        when b.status = 'expired' or b.hold_expires_at <= statement_timestamp() then 'expired'
        else 'pending'
      end as "ticketStatus",
      case
        when b.paid_at is not null then 'paid'
        when b.status = 'pending' and pay.status in ('requested', 'pending', 'reconciliation_pending')
          and (b.hold_expires_at <= statement_timestamp() or pay.status = 'reconciliation_pending'
            or pay.cancel_requested) then 'reconciling'
        when b.status = 'pending' and b.hold_expires_at > statement_timestamp()
          and st.status <> 'cancelled' then 'pending'
        else 'unconfirmed'
      end as "paymentStatus",
      case
        when r.refunded_at is not null then 'refunded'
        when r.booking_id is not null then 'pending'
        else null
      end as "refundStatus",
      (
        select coalesce(json_agg(json_build_object('rowNo', s.row_no, 'colNo', s.col_no)
          order by s.row_no, s.col_no), '[]'::json)
        from core.booking_seats bs join core.seats s on s.id = bs.seat_id
        where bs.booking_id = b.id
      ) as seats,
      (
        select coalesce(json_agg(json_build_object('name', co.name, 'quantity', bc.quantity)
          order by co.name, co.id), '[]'::json)
        from core.booking_combos bc join core.combos co on co.id = bc.combo_id
        where bc.booking_id = b.id
      ) as combos
    `),
    );
}

type Policy = Awaited<ReturnType<typeof readBookingPolicy>>;

export function bookingContactMatch(proof: BookingContactProof) {
  return { code: proof.code, contact_email: proof.contactEmail, contact_phone: proof.contactPhone };
}

function toReceipt(row: ReceiptRow, policy: Policy) {
  const {
    status,
    showtimeStatus,
    holdExpiresAt,
    cancelRequested,
    startsAt,
    endsAt,
    serverTime,
    ...details
  } = row;
  const deadline = cancellationDeadline(
    { status, hold_expires_at: holdExpiresAt },
    { status: showtimeStatus, start_time: startsAt },
    policy,
  );
  return {
    ...details,
    startsAt: startsAt.toISOString(),
    endsAt: endsAt.toISOString(),
    serverTime: serverTime.toISOString(),
    canCancel: !cancelRequested && deadline !== null && serverTime < deadline,
    cancelUntil: deadline?.toISOString() ?? null,
  };
}

export function createBookingRepository(db: Knex) {
  return {
    async findByContact(proof: BookingContactProof) {
      const row = await bookingDetails(db)
        .where(bookingContactMatch(proof))
        .whereNotNull('b.paid_at')
        .first();
      return row ? toReceipt(row, await readBookingPolicy(db)) : undefined;
    },
    async forBookings(ids: string[]) {
      if (ids.length === 0) return new Map<string, ReturnType<typeof toReceipt>>();
      const rows = await bookingDetails(db).whereIn('b.id', ids);
      const policy = await readBookingPolicy(db);
      return new Map(rows.map((row) => [row.id, toReceipt(row, policy)]));
    },
  };
}
