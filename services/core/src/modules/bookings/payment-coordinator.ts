import { randomUUID } from 'node:crypto';
import type { Knex } from 'knex';
import { ApiError } from '../../http/errors.js';
import type { BankPayment, BankPaymentClient } from './bank-payment-client.js';
import { paymentViewSchema, unsettledPaymentStatuses } from './bank-payment.schemas.js';
import type { z } from 'zod';

type Owner = { userId: string | null; sessionHash: string };
export type PaymentBinding = {
  booking_id: string;
  request_id: string;
  payment_id: string | null;
  amount: number;
  expires_at: Date;
  status: z.infer<typeof paymentViewSchema>['status'];
  cancel_requested: boolean;
  cancel_requested_by: string | null;
  cancel_reason: 'customer' | 'staff' | null;
  response: BankPayment | null;
  lease_id: string | null;
};
export function paymentView(binding?: PaymentBinding) {
  if (!binding) return null;
  const { status, cancel_requested: cancelRequested, response } = binding;
  return {
    status,
    cancelRequested,
    qr:
      status === 'pending' &&
      !cancelRequested &&
      !response?.cancelRequested &&
      response?.bank?.status === 'open' &&
      binding.expires_at > new Date()
        ? (response.qr ?? null)
        : null,
  };
}

function cancellation(binding: PaymentBinding, now: Knex.Raw) {
  return {
    status: 'cancelled',
    cancelled_at: now,
    cancelled_by: binding.cancel_requested_by,
    cancel_reason: binding.cancel_reason ?? 'customer',
  };
}

export type PaymentCoordinator = ReturnType<typeof createPaymentCoordinator>;
export function createPaymentCoordinator(db: Knex, client: BankPaymentClient) {
  function owned(query: Knex.QueryBuilder, owner: Owner) {
    return owner.userId
      ? query.where('user_id', owner.userId)
      : query.whereNull('user_id').where('session_token_hash', owner.sessionHash);
  }
  async function apply(payment: BankPayment, lease?: string) {
    return db.transaction(async (trx) => {
      const booking = await trx('core.bookings').where({ id: payment.bookingId }).first();
      if (!booking) throw new ApiError(404, 'RESOURCE_NOT_FOUND', 'Booking is unavailable.');
      // Every booking mutation follows showtime -> booking -> binding lock order.
      await trx('core.showtimes').where({ id: booking.showtime_id }).forUpdate().first();
      const current = await trx('core.bookings').where({ id: booking.id }).forUpdate().first();
      const binding = await trx<PaymentBinding>('core.booking_payments')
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
      if (lease && binding.lease_id !== lease) return;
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
            await trx('core.bookings')
              .where({ id: booking.id })
              .update(cancellation(binding, trx.fn.now()));
            await trx('core.booking_seats')
              .where({ booking_id: booking.id })
              .update({ active: false });
            await trx('core.booking_refunds')
              .insert({ booking_id: booking.id, amount: binding.amount })
              .onConflict('booking_id')
              .ignore();
          }
        } else if (!['paid', 'checked_in'].includes(current.status)) {
          await trx('core.bookings')
            .where({ id: booking.id })
            .whereNull('paid_at')
            .update({ paid_at: trx.fn.now() });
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
            binding.cancel_requested ? cancellation(binding, trx.fn.now()) : { status: 'expired' },
          );
        await trx('core.booking_seats').where({ booking_id: booking.id }).update({ active: false });
      }
    });
  }
  async function reconcile(id: string) {
    const lease = randomUUID();
    const rows = await db('core.booking_payments')
      .where({ booking_id: id })
      .whereIn('status', unsettledPaymentStatuses)
      .where((q) => q.whereNull('lease_until').orWhere('lease_until', '<', db.fn.now()))
      .update({ lease_id: lease, lease_until: db.raw("clock_timestamp()+interval '45 seconds'") })
      .returning('*');
    const binding = rows[0] as PaymentBinding | undefined;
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
      await apply(payment, lease);
      if (binding.cancel_requested && payment.status === 'pending')
        await apply(await client.cancel(payment.id), lease);
    } catch (error) {
      if (error instanceof ApiError && error.code === 'CHECKOUT_EXPIRED' && !binding.payment_id) {
        await db.transaction(async (trx) => {
          const booking = await trx('core.bookings').where({ id }).first();
          await trx('core.showtimes').where({ id: booking.showtime_id }).forUpdate().first();
          const current = await trx('core.bookings').where({ id }).forUpdate().first();
          const [closed] = await trx<PaymentBinding>('core.booking_payments')
            .where({ booking_id: id, lease_id: lease })
            .whereNull('payment_id')
            .whereIn('status', unsettledPaymentStatuses)
            .update({ status: 'expired' })
            .returning('*');
          if (closed && current.status === 'pending') {
            await trx('core.bookings')
              .where({ id })
              .update(
                closed.cancel_requested
                  ? cancellation(closed, trx.fn.now())
                  : { status: 'expired' },
              );
            await trx('core.booking_seats').where({ booking_id: id }).update({ active: false });
          }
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
      const showtime = await trx('core.showtimes')
        .where({ id: ref.showtime_id })
        .forUpdate()
        .first('status', 'start_time', trx.raw('clock_timestamp() as now'));
      const booking = await query.clone().forUpdate().first();
      const prior = await trx('core.booking_payments').where({ booking_id: id }).first();
      if (prior) return;
      if (['paid', 'checked_in'].includes(booking.status)) return;
      if (
        booking.status !== 'pending' ||
        booking.hold_expires_at <= showtime.now ||
        showtime.status !== 'on_sale' ||
        showtime.start_time <= showtime.now
      )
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
    const binding = await db<PaymentBinding>('core.booking_payments')
      .where({ booking_id: id })
      .first();
    const status =
      booking.status === 'pending' && !binding && booking.hold_expires_at <= new Date()
        ? 'expired'
        : booking.status;
    return {
      bookingId: id,
      showtimeId: booking.showtime_id as string,
      code: booking.paid_at ? booking.code : null,
      status,
      totalAmount: booking.total_amount,
      expiresAt: booking.hold_expires_at.toISOString(),
      paymentMethod: 'ap-bank' as const,
      payment: paymentView(binding),
      ...(['paid', 'checked_in'].includes(booking.status) ? { qrToken: booking.qr_token } : {}),
    };
  }
  async function processRefunds() {
    const due = await db('core.booking_refunds')
      .whereNull('refunded_at')
      .whereNotNull('amount')
      .whereExists(
        db('core.booking_payments as payment')
          .select('payment.booking_id')
          .whereRaw('?? = ??', ['payment.booking_id', 'core.booking_refunds.booking_id'])
          .whereNotNull('payment.payment_id'),
      )
      .where('next_attempt_at', '<=', db.fn.now())
      .where((q) => q.whereNull('lease_until').orWhere('lease_until', '<', db.fn.now()))
      .orderBy('next_attempt_at')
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
        const binding = await db<PaymentBinding>('core.booking_payments')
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
          .whereNull('refunded_at')
          .update({
            refund_id: result.id,
            ...(result.status === 'succeeded' ? { refunded_at: db.fn.now() } : {}),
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
    warmup: client.warmup,
    start,
    view,
    apply,
    reconcile,
    processRefunds,
    async process() {
      const due = await db('core.booking_payments')
        .whereIn('status', unsettledPaymentStatuses)
        .where('next_attempt_at', '<=', db.fn.now())
        .where((q) => q.whereNull('lease_until').orWhere('lease_until', '<', db.fn.now()))
        .orderBy('next_attempt_at')
        .limit(10)
        .select('booking_id');
      for (const row of due) await reconcile(row.booking_id);
      await processRefunds();
    },
  };
}
