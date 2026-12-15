import { randomBytes, randomInt } from 'node:crypto';
import type { Knex } from 'knex';
import { ApiError } from '../../http/errors.js';
import { hashToken } from '../auth/auth.crypto.js';
import { bookingContactMatch, createBookingRepository } from './booking.repository.js';
import type { BookingContactProof, Checkout } from './booking.schemas.js';
import { simulatePayment } from './payment-client.js';
import {
  paymentView,
  type PaymentBinding,
  type PaymentCoordinator,
} from './payment-coordinator.js';
import { unsettledPaymentStatuses } from './bank-payment.schemas.js';
import { cancellationDeadline, readBookingPolicy } from './policy.js';

const holdMinutes = 5;
const paymentMinutes = 10;
const codeAlphabet = '0123456789ABCDEFGHJKMNPQRSTVWXYZ';

type Owner = { userId: string | null; sessionHash: string };
type Booking = {
  id: string;
  code: string;
  showtime_id: string;
  cinema_id: string;
  user_id: string | null;
  session_token_hash: string | null;
  request_hash: string | null;
  idempotency_key: string | null;
  total_amount: number;
  hold_expires_at: Date;
  paid_at: Date | null;
  status: 'pending' | 'paid' | 'checked_in' | 'cancelled' | 'expired';
  qr_token: string;
};
type Showtime = {
  id: string;
  cinema_id: string;
  auditorium_id: string;
  start_time: Date;
  format: string;
  status: string;
  now: Date;
};

function notFound() {
  return new ApiError(404, 'RESOURCE_NOT_FOUND', 'Booking or showtime not found.');
}

function contactNotFound() {
  return new ApiError(
    404,
    'RESOURCE_NOT_FOUND',
    'Không tìm thấy vé hoặc thông tin tra cứu không chính xác.',
  );
}
function conflict(code: string, message: string) {
  return new ApiError(409, code, message);
}

async function lockShowtime(db: Knex, id: string) {
  const showtime = await db('core.showtimes')
    .where({ id })
    .forUpdate()
    .first<Showtime>('*', db.raw('clock_timestamp() as now'));
  if (!showtime) throw notFound();
  return showtime;
}

function requireOnSale(showtime: Showtime) {
  if (showtime.status !== 'on_sale' || showtime.start_time <= showtime.now) {
    throw conflict('SHOWTIME_NOT_ON_SALE', 'This showtime is not on sale.');
  }
}

function owned(query: Knex.QueryBuilder, owner: Owner) {
  return owner.userId
    ? query.where('user_id', owner.userId)
    : query.whereNull('user_id').where('session_token_hash', owner.sessionHash);
}

function sessionHolds(db: Knex, showtimeId: string, owner: Owner) {
  return db('core.seat_holds').where({
    showtime_id: showtimeId,
    session_token_hash: owner.sessionHash,
  });
}

async function requireNoPendingBooking(db: Knex, showtimeId: string, owner: Owner) {
  const pending = await db('core.bookings')
    .where({ showtime_id: showtimeId, status: 'pending' })
    .andWhere((query) => {
      query.where('session_token_hash', owner.sessionHash);
      if (owner.userId) query.orWhere('user_id', owner.userId);
    })
    .first('id');
  if (pending)
    throw conflict('BOOKING_ALREADY_PENDING', 'A booking for this showtime is already pending.');
}

async function expire(db: Knex, showtimeId: string, now: Date) {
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
        .whereRaw('booking_id=core.bookings.id')
        .whereIn('status', ['requested', 'pending', 'reconciliation_pending']),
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

function bookingInfo(booking: Booking, providerPending = false) {
  return {
    bookingId: booking.id,
    code: booking.paid_at ? booking.code : null,
    showtimeId: booking.showtime_id,
    totalAmount: booking.total_amount,
    status:
      booking.status === 'pending' && !providerPending && booking.hold_expires_at <= new Date()
        ? 'expired'
        : booking.status,
    expiresAt: booking.hold_expires_at.toISOString(),
  };
}

function tickets(booking: Booking) {
  return booking.status === 'paid' || booking.status === 'checked_in'
    ? { qrToken: booking.qr_token }
    : {};
}

export function createBookingService(
  db: Knex,
  payment = simulatePayment,
  coordinator?: PaymentCoordinator,
) {
  const receipts = createBookingRepository(db);
  return {
    async hold(showtimeId: string, owner: Owner, seatIds: string[]) {
      return db.transaction(async (trx) => {
        const showtime = await lockShowtime(trx, showtimeId);
        requireOnSale(showtime);
        await expire(trx, showtimeId, showtime.now);
        await requireNoPendingBooking(trx, showtimeId, owner);

        const seats = await trx('core.seats')
          .where({ auditorium_id: showtime.auditorium_id })
          .whereNull('archived_at')
          .whereIn('id', seatIds)
          .forKeyShare()
          .select('id');
        if (seats.length !== seatIds.length)
          throw conflict('SEATS_UNAVAILABLE', 'One or more seats are unavailable.');

        const previousHolds = sessionHolds(trx, showtimeId, owner);

        const otherHold = await trx('core.seat_holds')
          .where({ showtime_id: showtimeId })
          .whereIn('seat_id', seatIds)
          .whereNotIn('id', previousHolds.clone().select('id'))
          .first('id');
        const assigned = await trx('core.booking_seats')
          .where({ showtime_id: showtimeId, active: true })
          .whereIn('seat_id', seatIds)
          .first('seat_id');
        if (assigned || otherHold)
          throw conflict('SEATS_UNAVAILABLE', 'One or more seats are unavailable.');

        const prior = await previousHolds
          .clone()
          .orderBy('expires_at')
          .first<{ expires_at: Date }>('expires_at');
        const expiresAt =
          prior?.expires_at ??
          new Date(
            Math.min(showtime.start_time.getTime(), showtime.now.getTime() + holdMinutes * 60_000),
          );
        await previousHolds.del();
        await trx('core.seat_holds').insert(
          seatIds.map((id) => ({
            showtime_id: showtimeId,
            seat_id: id,
            user_id: owner.userId,
            session_token_hash: owner.sessionHash,
            expires_at: expiresAt,
            created_at: showtime.now,
          })),
        );
        return { seatIds, expiresAt: expiresAt.toISOString() };
      });
    },

    async release(showtimeId: string, owner: Owner) {
      await db.transaction(async (trx) => {
        await lockShowtime(trx, showtimeId);
        await sessionHolds(trx, showtimeId, owner)
          .whereRaw('user_id IS NOT DISTINCT FROM ?::uuid', [owner.userId])
          .del();
      });
    },

    async checkout(owner: Owner, input: Checkout, key: string) {
      return db.transaction(async (trx) => {
        const showtime = await lockShowtime(trx, input.showtimeId);
        const requestHash = hashToken(
          JSON.stringify({
            ...input,
            seatIds: [...input.seatIds].sort(),
            combos: [...input.combos].sort((a, b) => a.comboId.localeCompare(b.comboId)),
          }),
        );
        const replay = await trx<Booking>('core.bookings')
          .where({
            showtime_id: showtime.id,
            session_token_hash: owner.sessionHash,
            idempotency_key: key,
          })
          .first();
        if (replay) {
          if (replay.request_hash !== requestHash || replay.user_id !== owner.userId) {
            throw conflict('IDEMPOTENCY_CONFLICT', 'This idempotency key was already used.');
          }
          return { data: bookingInfo(replay), replay: true };
        }

        if (!owner.userId && !input.contactPhone) {
          throw new ApiError(
            422,
            'VALIDATION_ERROR',
            'A phone number is required for guest checkout.',
            [
              {
                field: 'contactPhone',
                message: 'Enter a phone number to look up your ticket later.',
              },
            ],
          );
        }

        requireOnSale(showtime);
        await expire(trx, showtime.id, showtime.now);
        await requireNoPendingBooking(trx, showtime.id, owner);
        const held = await sessionHolds(trx, showtime.id, owner)
          .whereRaw('user_id IS NOT DISTINCT FROM ?::uuid', [owner.userId])
          .whereIn('seat_id', input.seatIds)
          .select('seat_id');
        if (held.length !== input.seatIds.length)
          throw conflict('HOLD_REQUIRED', 'Hold these seats before checkout.');

        const seats = await trx('core.seats as s')
          .join('core.seat_prices as p', 'p.seat_type', 's.type')
          .where('p.format', showtime.format)
          .whereNull('s.archived_at')
          .whereIn('s.id', input.seatIds)
          .select<{ id: string; price: number }[]>('s.id', 'p.price');
        if (seats.length !== held.length)
          throw conflict('PRICE_UNAVAILABLE', 'A seat price is unavailable.');
        const quantities = new Map(
          input.combos.map(({ comboId, quantity }) => [comboId, quantity]),
        );
        const combos = await trx('core.combos')
          .whereNull('archived_at')
          .whereIn('id', [...quantities.keys()])
          .select<{ id: string; price: number }[]>('id', 'price');
        if (combos.length !== quantities.size)
          throw conflict('COMBO_UNAVAILABLE', 'A selected combo is unavailable.');
        const total =
          seats.reduce((sum, seat) => sum + seat.price, 0) +
          combos.reduce((sum, combo) => sum + combo.price * quantities.get(combo.id)!, 0);
        if (total > 2147483647)
          throw conflict('PRICE_UNAVAILABLE', 'Booking total exceeds the supported range.');
        const code = Array.from(
          { length: 10 },
          () => codeAlphabet[randomInt(codeAlphabet.length)],
        ).join('');
        const [booking] = await trx<Booking>('core.bookings')
          .insert({
            code,
            qr_token: randomBytes(32).toString('hex'),
            cinema_id: showtime.cinema_id,
            showtime_id: showtime.id,
            user_id: owner.userId,
            session_token_hash: owner.sessionHash,
            contact_name: input.contactName,
            contact_email: input.contactEmail,
            contact_phone: input.contactPhone ?? null,
            status: 'pending',
            total_amount: total,
            hold_expires_at: new Date(
              Math.min(
                showtime.start_time.getTime(),
                showtime.now.getTime() + paymentMinutes * 60_000,
              ),
            ),
            created_at: showtime.now,
            idempotency_key: key,
            request_hash: requestHash,
          } as Knex.DbRecord<Booking>)
          .returning('*');

        await trx('core.booking_seats').insert(
          seats.map(({ id, price }) => ({
            showtime_id: showtime.id,
            booking_id: booking.id,
            seat_id: id,
            price,
          })),
        );
        if (combos.length)
          await trx('core.booking_combos').insert(
            combos.map(({ id, price }) => ({
              booking_id: booking.id,
              combo_id: id,
              quantity: quantities.get(id),
              unit_price: price,
            })),
          );
        await sessionHolds(trx, showtime.id, owner).del();
        return { data: bookingInfo(booking), replay: false };
      });
    },

    async pay(id: string, owner: Owner) {
      if (coordinator) return coordinator.start(id, owner);
      return db.transaction(async (trx) => {
        const query = owned(trx('core.bookings').where({ id }), owner);
        const ref = await query.clone().first<{ showtime_id: string }>('showtime_id');
        if (!ref) throw notFound();
        const showtime = await lockShowtime(trx, ref.showtime_id);
        const booking: Booking | undefined = await query.clone().forUpdate().first();
        if (!booking) throw notFound();
        if (booking.status === 'paid' || booking.status === 'checked_in') {
          return { ...bookingInfo(booking), ...tickets(booking) };
        }
        if (await trx('core.booking_payments').where({ booking_id: id }).first('booking_id')) {
          throw new ApiError(
            503,
            'PAYMENT_UNAVAILABLE',
            'This booking requires AP Bank reconciliation.',
          );
        }
        requireOnSale(showtime);
        if (booking.status !== 'pending' || booking.hold_expires_at <= showtime.now) {
          throw conflict('CHECKOUT_EXPIRED', 'This checkout is no longer payable.');
        }
        await payment(
          id,
          { amount: booking.total_amount, expiresAt: booking.hold_expires_at.toISOString() },
          'succeeded',
        );
        const [paid] = await trx<Booking>('core.bookings')
          .where({ id })
          .update({ status: 'paid', paid_at: trx.fn.now() } as Knex.DbRecord<Booking>)
          .returning('*');
        return { ...bookingInfo(paid), ...tickets(paid) };
      });
    },

    async get(id: string, owner: Owner) {
      const read = async (trx: Knex) => {
        const booking: Booking | undefined = await owned(
          trx('core.bookings').where({ id }),
          owner,
        ).first();
        if (!booking) throw notFound();
        const binding = await trx<PaymentBinding>('core.booking_payments')
          .where({ booking_id: id })
          .first();
        const refund = await trx('core.booking_refunds')
          .where({ booking_id: id })
          .first('amount', 'refunded_at');
        const details = (await createBookingRepository(trx).forBookings([id])).get(id);
        return {
          ...bookingInfo(booking, details?.paymentStatus === 'reconciling'),
          ...tickets(booking),
          ...details,
          paymentMethod: binding || coordinator ? ('ap-bank' as const) : ('simulated' as const),
          payment: paymentView(binding),
          refund: refund
            ? { amount: refund.amount, status: refund.refunded_at ? 'refunded' : 'pending' }
            : null,
        };
      };
      return db.isTransaction
        ? read(db)
        : db.transaction(read, { isolationLevel: 'repeatable read', readOnly: true });
    },

    async lookup(proof: BookingContactProof) {
      const receipt = await receipts.findByContact(proof);
      if (!receipt) throw contactNotFound();
      const { id: _id, ...ticket } = receipt;
      return ticket;
    },

    async history(userId: string, page: number, limit: number) {
      const base = db<Booking>('core.bookings').where({ user_id: userId });
      const count = await base.clone().count<{ count: string }[]>({ count: '*' }).first();
      const rows = await base
        .orderBy('created_at', 'desc')
        .orderBy('id')
        .limit(limit)
        .offset((page - 1) * limit);
      const details = await receipts.forBookings(rows.map(({ id }) => id));
      return {
        data: rows.map((row) => {
          const receipt = details.get(row.id);
          return { ...bookingInfo(row, receipt?.paymentStatus === 'reconciling'), ...receipt };
        }),
        totalItems: Number(count?.count ?? 0),
      };
    },

    async cancel(id: string | null, proof: Owner | BookingContactProof | { adminUserId: string }) {
      const result = await db.transaction(async (trx) => {
        const bookings = trx('core.bookings');
        const query =
          'code' in proof
            ? bookings.where(bookingContactMatch(proof)).whereNotNull('paid_at')
            : 'adminUserId' in proof
              ? bookings.where({ id })
              : owned(bookings.where({ id }), proof);
        const missing = 'code' in proof ? contactNotFound : notFound;
        const ref = await query.clone().first<{ showtime_id: string }>('showtime_id');
        if (!ref) throw missing();
        const showtime = await lockShowtime(trx, ref.showtime_id);
        const current: Booking | undefined = await query.clone().forUpdate().first();
        if (!current) throw missing();
        if (current.status === 'cancelled') return bookingInfo(current);
        if (
          showtime.start_time <= showtime.now ||
          !['on_sale', 'scheduled'].includes(showtime.status)
        ) {
          throw conflict(
            'BOOKING_NOT_CANCELLABLE',
            'This showtime no longer accepts cancellations.',
          );
        }
        const policy = await readBookingPolicy(trx);
        const deadline = cancellationDeadline(current, showtime, policy);
        if (!deadline || showtime.now >= deadline) {
          throw conflict(
            'BOOKING_NOT_CANCELLABLE',
            'This booking cannot be cancelled under the current policy.',
          );
        }
        const actor =
          'adminUserId' in proof ? proof.adminUserId : 'userId' in proof ? proof.userId : null;
        const reason = 'adminUserId' in proof ? 'staff' : 'customer';
        const bankBinding = await trx('core.booking_payments')
          .where({ booking_id: current.id })
          .whereIn('status', unsettledPaymentStatuses)
          .first('cancel_requested');
        if (bankBinding) {
          if (!coordinator)
            throw new ApiError(
              503,
              'PAYMENT_UNAVAILABLE',
              'This booking requires AP Bank reconciliation.',
            );
          if (!bankBinding.cancel_requested) {
            await trx('core.booking_payments').where({ booking_id: current.id }).update({
              cancel_requested: true,
              cancel_requested_by: actor,
              cancel_reason: reason,
              next_attempt_at: trx.fn.now(),
            });
          }
          return { ...bookingInfo(current), deferred: true };
        }
        if (current.status === 'paid') {
          const amount = Math.floor((current.total_amount * policy.refundPercent) / 100);
          if (amount > 0)
            await trx('core.booking_refunds').insert({ booking_id: current.id, amount });
        }
        const [cancelled] = await trx<Booking>('core.bookings')
          .where({ id: current.id })
          .update({
            status: 'cancelled',
            cancelled_at: showtime.now,
            cancelled_by: actor,
            cancel_reason: reason,
          } as Knex.DbRecord<Booking>)
          .returning('*');
        await trx('core.booking_seats').where({ booking_id: current.id }).update({ active: false });
        return bookingInfo(cancelled);
      });
      if ('deferred' in result) {
        await coordinator?.reconcile(result.bookingId);
        const current: Booking = await db('core.bookings').where({ id: result.bookingId }).first();
        return bookingInfo(current, true);
      }
      return result;
    },
  };
}
export type BookingService = ReturnType<typeof createBookingService>;
