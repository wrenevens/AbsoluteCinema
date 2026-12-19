import { Router, type RequestHandler } from 'express';
import type { Knex } from 'knex';
import { z } from 'zod';
import { ApiError } from '../../http/errors.js';
import { ok } from '../../http/responses.js';
import { parseOrThrow } from '../../http/validation.js';
import { authorize, scopeToCinema } from '../../middleware/auth.js';
import { unsettledPaymentStatuses } from './bank-payment.schemas.js';
import type { BookingService } from './booking.service.js';
import { cancellationDeadline, readBookingPolicy } from './policy.js';

export const operationsPagination = z.strictObject({
  page: z.coerce.number().int().min(1).max(1_000_000).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
});
export const bookingQuery = operationsPagination.extend({
  cinemaId: z.uuid().optional(),
  showtimeId: z.uuid().optional(),
  status: z.enum(['pending', 'paid', 'checked_in', 'cancelled', 'expired']).optional(),
  code: z
    .string()
    .trim()
    .toUpperCase()
    .regex(/^[0-9A-HJKMNP-TV-Z]{10}$/)
    .optional(),
});
export const showtimeParams = z.object({ cinemaId: z.uuid(), showtimeId: z.uuid() });
export const bookingParams = z.object({ bookingId: z.uuid() });

function bookingRows(db: Knex) {
  return db('core.bookings as b')
    .join('core.showtimes as st', 'st.id', 'b.showtime_id')
    .join('core.movies as m', 'm.id', 'st.movie_id');
}

async function listPage(
  base: Knex.QueryBuilder,
  { page, limit }: z.infer<typeof operationsPagination>,
) {
  const count = await base
    .clone()
    .clearSelect()
    .count<{ count: string }[]>('b.id as count')
    .first();
  const totalItems = Number(count?.count ?? 0);
  const items = await base
    .orderBy('b.created_at', 'desc')
    .orderBy('b.id')
    .limit(limit)
    .offset((page - 1) * limit);
  return {
    items,
    meta: { pagination: { page, limit, totalItems, totalPages: Math.ceil(totalItems / limit) } },
  };
}

function seatLabels(db: Knex) {
  return db.raw(`(
    SELECT coalesce(json_agg(json_build_object('rowNo', s.row_no, 'colNo', s.col_no)
      ORDER BY s.row_no, s.col_no), '[]'::json)
    FROM core.booking_seats bs JOIN core.seats s ON s.id = bs.seat_id
    WHERE bs.booking_id = b.id
  ) AS seats`);
}

function operationalRows(db: Knex, cinemaId?: string) {
  const base = bookingRows(db)
    .leftJoin('core.booking_refunds as r', 'r.booking_id', 'b.id')
    .select({
      bookingId: 'b.id',
      bookingCode: db.raw('CASE WHEN b.paid_at IS NOT NULL THEN b.code END'),
      cinemaId: 'b.cinema_id',
      showtimeId: 'b.showtime_id',
      movieTitle: 'm.title',
      startsAt: 'st.start_time',
      contactName: 'b.contact_name',
      totalAmount: 'b.total_amount',
      createdAt: 'b.created_at',
      paidAt: 'b.paid_at',
      checkedInAt: 'b.checked_in_at',
      refundAmount: 'r.amount',
      refundedAt: 'r.refunded_at',
      status: operationalStatus(db),
    })
    .select(seatLabels(db));
  if (cinemaId) base.where('b.cinema_id', cinemaId);
  return base;
}

function operationalStatus(db: Knex) {
  return db.raw(`CASE WHEN b.status = 'pending' AND b.hold_expires_at <= statement_timestamp()
    AND NOT EXISTS (SELECT 1 FROM core.booking_payments pay WHERE pay.booking_id = b.id
      AND pay.status IN ('requested', 'pending', 'reconciliation_pending'))
    THEN 'expired' ELSE b.status END`);
}

export function createBookingOperationsRouter(
  db: Knex,
  authenticate: RequestHandler,
  bookingService: Pick<BookingService, 'cancel'>,
) {
  const router = Router();
  router.get(
    '/admin/bookings',
    authenticate,
    authorize('bookings:read-operations'),
    async (req, res) => {
      const query = parseOrThrow(bookingQuery, req.query, 400);
      const user = req.user!;
      let cinemaId = query.cinemaId;
      if (user.role !== 'admin') {
        if (!user.cinemaId) throw new ApiError(403, 'FORBIDDEN', 'No cinema scope assigned.');
        if (cinemaId && cinemaId !== user.cinemaId) {
          throw new ApiError(404, 'RESOURCE_NOT_FOUND', 'Cinema not found.');
        }
        cinemaId = user.cinemaId;
      }
      const base = operationalRows(db, cinemaId);
      if (query.showtimeId) base.where('b.showtime_id', query.showtimeId);
      if (query.status) base.whereRaw('? = ?', [operationalStatus(db), query.status]);
      if (query.code) base.where('b.code', query.code).whereNotNull('b.paid_at');
      const { items, meta } = await listPage(base, query);
      res.set('Cache-Control', 'no-store');
      ok(res, items, meta);
    },
  );

  router.get(
    '/admin/bookings/:bookingId',
    authenticate,
    authorize('bookings:read-operations'),
    async (req, res) => {
      const { bookingId } = parseOrThrow(bookingParams, req.params, 400);
      const { role, cinemaId } = req.user!;
      if (role !== 'admin' && !cinemaId) {
        throw new ApiError(403, 'FORBIDDEN', 'No cinema scope assigned.');
      }
      const booking = await operationalRows(db, role === 'admin' ? undefined : cinemaId!)
        .where('b.id', bookingId)
        .select({
          holdExpiresAt: 'b.hold_expires_at',
          showtimeStatus: 'st.status',
          now: db.raw('statement_timestamp()'),
          cancellationPending: db.raw('EXISTS (?)', [
            db('core.booking_payments as payment')
              .select(db.raw('1'))
              .where('payment.booking_id', db.ref('b.id'))
              .where('payment.cancel_requested', true)
              .whereIn('payment.status', unsettledPaymentStatuses),
          ]),
        })
        .select(
          db.raw(`(
          SELECT coalesce(json_agg(json_build_object('name', c.name, 'quantity', bc.quantity,
            'unitPrice', bc.unit_price) ORDER BY c.name, c.id), '[]'::json)
          FROM core.booking_combos bc JOIN core.combos c ON c.id = bc.combo_id
          WHERE bc.booking_id = b.id
        ) AS combos`),
        )
        .first();
      if (!booking) throw new ApiError(404, 'RESOURCE_NOT_FOUND', 'Booking not found.');
      const { holdExpiresAt, showtimeStatus, now, ...detail } = booking;
      let cancelUntil: Date | null = null;
      if (!detail.cancellationPending && ['pending', 'paid'].includes(detail.status)) {
        const deadline = cancellationDeadline(
          { status: detail.status, hold_expires_at: holdExpiresAt },
          { status: showtimeStatus, start_time: detail.startsAt },
          await readBookingPolicy(db),
        );
        if (deadline && deadline > now) cancelUntil = deadline;
      }
      res.set('Cache-Control', 'no-store');
      ok(res, { ...detail, cancelUntil });
    },
  );

  router.post(
    '/admin/bookings/:bookingId/cancel',
    authenticate,
    authorize('bookings:cancel-operations'),
    async (req, res) => {
      const { bookingId } = parseOrThrow(bookingParams, req.params, 400);
      const booking = await bookingService.cancel(bookingId, { adminUserId: req.user!.id });
      res.set('Cache-Control', 'no-store');
      ok(res, booking);
    },
  );

  router.get(
    '/cinemas/:cinemaId/showtimes/:showtimeId/attendees',
    authenticate,
    authorize('tickets:roster'),
    scopeToCinema(),
    async (req, res) => {
      const { cinemaId, showtimeId } = parseOrThrow(showtimeParams, req.params, 400);
      const query = parseOrThrow(operationsPagination, req.query, 400);
      const showtime = await db('core.showtimes')
        .where({ id: showtimeId, cinema_id: cinemaId })
        .first('id');
      if (!showtime) throw new ApiError(404, 'RESOURCE_NOT_FOUND', 'Showtime not found.');
      const base = bookingRows(db)
        .where({ 'b.cinema_id': cinemaId, 'b.showtime_id': showtimeId })
        .whereIn('b.status', ['paid', 'checked_in'])
        .select({
          bookingId: 'b.id',
          bookingCode: 'b.code',
          contactName: 'b.contact_name',
          status: 'b.status',
          checkedInAt: 'b.checked_in_at',
        })
        .select(seatLabels(db));
      const { items, meta } = await listPage(base, query);
      res.set('Cache-Control', 'no-store');
      ok(res, items, meta);
    },
  );
  return router;
}
