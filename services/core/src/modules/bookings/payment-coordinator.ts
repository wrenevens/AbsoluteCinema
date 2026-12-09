import { randomUUID } from 'node:crypto';
import type { Knex } from 'knex';
import { ApiError } from '../../http/errors.js';
import type { BankPayment, BankPaymentClient } from './bank-payment-client.js';

type Owner = { userId: string | null; sessionHash: string };
type Binding = {
  booking_id: string;
  request_id: string;
  payment_id: string | null;
  amount: number;
  expires_at: Date;
  status: string;
  cancel_requested: boolean;
  response: BankPayment | null;
  lease_id: string | null;
};
export type PaymentCoordinator = ReturnType<typeof createPaymentCoordinator>;
export function createPaymentCoordinator(db: Knex, client: BankPaymentClient) {
  function owned(query: Knex.QueryBuilder, owner: Owner) {
    return owner.userId
      ? query.where('user_id', owner.userId)
      : query.whereNull('user_id').where('session_token_hash', owner.sessionHash);
  }
  async function apply(payment: BankPayment) {
    if (!payment || !['pending', 'succeeded', 'expired', 'cancelled'].includes(payment.status))
      throw new ApiError(409, 'PAYMENT_CONFLICT', 'Invalid payment state.');
    return db.transaction(async (trx) => {
      const booking = await trx('core.bookings').where({ id: payment.bookingId }).first();
      if (!booking) throw new ApiError(404, 'RESOURCE_NOT_FOUND', 'Booking is unavailable.');
      // Every booking mutation follows showtime -> booking -> binding lock order.
      await trx('core.showtimes').where({ id: booking.showtime_id }).forUpdate().first();
      const current = await trx('core.bookings').where({ id: booking.id }).forUpdate().first();
      const binding = await trx<Binding>('core.booking_payments')
        .where({ booking_id: booking.id })
        .forUpdate()
        .first();
      if (
        !binding ||
        (binding.payment_id && binding.payment_id !== payment.id) ||
        binding.amount !== payment.amount ||
        payment.currency !== 'VND' ||
        Date.parse(payment.expiresAt) !== binding.expires_at.getTime()
      ) {
        throw new ApiError(409, 'PAYMENT_CONFLICT', 'Payment does not match its booking.');
      }
      if (
        ['succeeded', 'cancelled', 'expired'].includes(binding.status) &&
        payment.status !== binding.status
      )
        return;
      await trx('core.booking_payments')
        .where({ booking_id: booking.id })
        .update({
          payment_id: payment.id,
          response: payment,
          status: payment.status,
          last_error: null,
          next_attempt_at: trx.raw("clock_timestamp()+interval '5 seconds'"),
        });
      if (payment.status === 'succeeded') {
        const seats = await trx('core.booking_seats')
          .where({ booking_id: booking.id })
          .select('active');
        if (current.status === 'pending' && seats.length > 0 && seats.every((s) => s.active)) {
          await trx('core.bookings')
            .where({ id: booking.id })
            .update({ status: 'paid', paid_at: trx.fn.now() });
          // Cancellation requested before capture must be compensated in full.
          if (binding.cancel_requested) {
            await trx('core.bookings').where({ id: booking.id }).update({
              status: 'cancelled',
              cancelled_at: trx.fn.now(),
              cancel_reason: 'customer',
            });
            await trx('core.booking_seats')
              .where({ booking_id: booking.id })
              .update({ active: false });
            await trx('core.booking_refunds')
              .insert({ booking_id: booking.id, amount: binding.amount })
              .onConflict('booking_id')
              .ignore();
          }
        } else if (!['paid', 'checked_in'].includes(current.status)) {
          await trx('core.booking_refunds')
            .insert({ booking_id: booking.id, amount: binding.amount })
            .onConflict('booking_id')
            .ignore();
        }
      } else if (
        ['cancelled', 'expired'].includes(payment.status) &&
        current.status === 'pending'
      ) {
        await trx('core.bookings')
          .where({ id: booking.id })
          .update(
            binding.cancel_requested
              ? { status: 'cancelled', cancelled_at: trx.fn.now(), cancel_reason: 'customer' }
              : { status: 'expired' },
          );
        await trx('core.booking_seats').where({ booking_id: booking.id }).update({ active: false });
      }
    });
  }
  async function reconcile(id: string) {
    const lease = randomUUID();
    const rows = await db('core.booking_payments')
      .where({ booking_id: id })
      .whereIn('status', ['requested', 'pending', 'reconciliation_pending'])
      .where((q) => q.whereNull('lease_until').orWhere('lease_until', '<', db.fn.now()))
      .update({ lease_id: lease, lease_until: db.raw("clock_timestamp()+interval '45 seconds'") })
      .returning('*');
    const binding = rows[0] as Binding | undefined;
    if (!binding) return;
    try {
      const payment = binding.payment_id
        ? await (binding.cancel_requested
            ? client.cancel(binding.payment_id)
            : client.sync(binding.payment_id))
        : await client.create(
            {
              bookingId: id,
              amount: binding.amount,
              currency: 'VND',
              description: `AbsoluteCinema ${id}`,
              expiresAt: binding.expires_at.toISOString(),
            },
            binding.request_id,
          );
      await apply(payment);
      if (binding.cancel_requested && payment.status === 'pending')
        await apply(await client.cancel(payment.id));
    } catch (error) {
      if (error instanceof ApiError && error.code === 'CHECKOUT_EXPIRED' && !binding.payment_id) {
        await db.transaction(async (trx) => {
          const booking = await trx('core.bookings').where({ id }).first();
          await trx('core.showtimes').where({ id: booking.showtime_id }).forUpdate().first();
          await trx('core.bookings').where({ id, status: 'pending' }).update({ status: 'expired' });
          await trx('core.booking_seats').where({ booking_id: id }).update({ active: false });
          await trx('core.booking_payments')
            .where({ booking_id: id, lease_id: lease })
            .update({ status: 'expired' });
        });
      } else {
        await db('core.booking_payments')
          .where({ booking_id: id, lease_id: lease })
          .whereNotIn('status', ['succeeded', 'cancelled', 'expired'])
          .update({
            status: 'reconciliation_pending',
            last_error: error instanceof ApiError ? error.code : 'PAYMENT_UNAVAILABLE',
            next_attempt_at: db.raw("clock_timestamp()+interval '10 seconds'"),
          });
      }
    } finally {
      await db('core.booking_payments')
        .where({ booking_id: id, lease_id: lease })
        .update({ lease_id: null, lease_until: null });
    }
  }
  async function start(id: string, owner: Owner) {
    await db.transaction(async (trx) => {
      const query = owned(trx('core.bookings').where({ id }), owner);
      const ref = await query.clone().first();
      if (!ref) throw new ApiError(404, 'RESOURCE_NOT_FOUND', 'Booking is unavailable.');
      await trx('core.showtimes').where({ id: ref.showtime_id }).forUpdate().first();
      const booking = await query.clone().forUpdate().first();
      const prior = await trx('core.booking_payments').where({ booking_id: id }).first();
      if (prior) return;
      if (['paid', 'checked_in'].includes(booking.status)) return;
      if (booking.status !== 'pending' || booking.hold_expires_at <= new Date())
        throw new ApiError(409, 'CHECKOUT_EXPIRED', 'Checkout has expired.');
      if (booking.total_amount === 0) {
        await trx('core.bookings').where({ id }).update({ status: 'paid', paid_at: trx.fn.now() });
        return;
      }
      await trx('core.booking_payments').insert({
        booking_id: id,
        amount: booking.total_amount,
        expires_at: booking.hold_expires_at,
      });
    });
    await reconcile(id);
    return view(id, owner);
  }
  async function view(id: string, owner: Owner) {
    const booking = await owned(db('core.bookings').where({ id }), owner).first();
    if (!booking) throw new ApiError(404, 'RESOURCE_NOT_FOUND', 'Booking is unavailable.');
    const binding = await db<Binding>('core.booking_payments').where({ booking_id: id }).first();
    const status =
      booking.status === 'pending' && !binding && booking.hold_expires_at <= new Date()
        ? 'expired'
        : booking.status;
    return {
      bookingId: id,
      code: booking.code,
      status,
      totalAmount: booking.total_amount,
      expiresAt: booking.hold_expires_at.toISOString(),
      payment: binding
        ? { ...binding.response, status: binding.status, cancelRequested: binding.cancel_requested }
        : null,
      ...(['paid', 'checked_in'].includes(booking.status) ? { qrToken: booking.qr_token } : {}),
    };
  }
  async function cancelPending(id: string) {
    await db('core.booking_payments')
      .where({ booking_id: id })
      .whereIn('status', ['requested', 'pending', 'reconciliation_pending'])
      .update({ cancel_requested: true, next_attempt_at: db.fn.now() });
    await reconcile(id);
  }
  async function processRefunds() {
    const due = await db('core.booking_refunds')
      .whereNull('refunded_at')
      .whereNotNull('amount')
      .where('next_attempt_at', '<=', db.fn.now())
      .limit(10)
      .select('booking_id');
    for (const { booking_id: id } of due) {
      const lease = randomUUID();
      const [refund] = await db('core.booking_refunds')
        .where({ booking_id: id })
        .whereNull('refunded_at')
        .where((q) => q.whereNull('lease_until').orWhere('lease_until', '<', db.fn.now()))
        .update({ lease_id: lease, lease_until: db.raw("clock_timestamp()+interval '45 seconds'") })
        .returning('*');
      if (!refund) continue;
      try {
        const binding = await db<Binding>('core.booking_payments')
          .where({ booking_id: id })
          .first();
        if (!binding?.payment_id) throw Error('Payment binding unavailable');
        const result = refund.refund_id
          ? await client.refundStatus(refund.refund_id)
          : await client.refund(binding.payment_id, refund.amount, refund.request_id);
        if (
          result.paymentId !== binding.payment_id ||
          result.bookingId !== id ||
          result.amount !== refund.amount
        )
          throw Error('Refund binding mismatch');
        await db('core.booking_refunds')
          .where({ booking_id: id, lease_id: lease })
          .update({
            refund_id: result.id,
            refunded_at: result.status === 'succeeded' ? db.fn.now() : null,
          });
      } catch {
        /* Durable request_id is reused after an ambiguous response. */
      } finally {
        await db('core.booking_refunds')
          .where({ booking_id: id, lease_id: lease })
          .update({
            lease_id: null,
            lease_until: null,
            attempt_count: db.raw('attempt_count+1'),
            next_attempt_at: db.raw("clock_timestamp()+interval '15 seconds'"),
          });
      }
    }
  }
  return {
    start,
    view,
    apply,
    reconcile,
    cancelPending,
    processRefunds,
    async process() {
      const due = await db('core.booking_payments')
        .whereIn('status', ['requested', 'pending', 'reconciliation_pending'])
        .where('next_attempt_at', '<=', db.fn.now())
        .limit(10)
        .select('booking_id');
      for (const row of due) await reconcile(row.booking_id);
      await processRefunds();
    },
  };
}
