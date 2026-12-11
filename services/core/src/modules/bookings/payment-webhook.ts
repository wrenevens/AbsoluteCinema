import { createHmac, timingSafeEqual } from 'node:crypto';
import express, { Router } from 'express';
import type { Knex } from 'knex';
import { ApiError } from '../../http/errors.js';
import { createPaymentCoordinator } from './payment-coordinator.js';
import type { BankPaymentClient } from './bank-payment-client.js';
import { paymentEventHeaders, paymentEventSchema } from './bank-payment.schemas.js';

export function createPaymentWebhook(db: Knex, secret: string | undefined) {
  const router = Router();
  router.post(
    '/webhooks/payment-provider',
    express.raw({ type: 'application/json', limit: '32kb' }),
    async (req, res) => {
      const timestamp = req.get('X-Webhook-Timestamp') ?? '',
        id = req.get('X-Webhook-Event-Id') ?? '',
        signature = req.get('X-Webhook-Signature') ?? '';
      const headers = paymentEventHeaders.safeParse({
        'X-Webhook-Timestamp': timestamp,
        'X-Webhook-Event-Id': id,
        'X-Webhook-Signature': signature,
      });
      if (
        !secret ||
        secret.length < 32 ||
        !headers.success ||
        Math.abs(Date.now() / 1000 - Number(timestamp)) > 300 ||
        !Buffer.isBuffer(req.body)
      )
        throw new ApiError(401, 'UNAUTHORIZED', 'Invalid webhook signature.');
      const expected =
        'v1=' +
        createHmac('sha256', secret).update(`${timestamp}.${id}.`).update(req.body).digest('hex');
      if (
        signature.length !== expected.length ||
        !timingSafeEqual(Buffer.from(signature), Buffer.from(expected))
      )
        throw new ApiError(401, 'UNAUTHORIZED', 'Invalid webhook signature.');
      let parsed: unknown;
      try {
        parsed = JSON.parse(req.body.toString('utf8'));
      } catch {
        throw new ApiError(400, 'VALIDATION_ERROR', 'Invalid webhook body.');
      }
      const event = paymentEventSchema.safeParse(parsed);
      if (!event.success || event.data.eventId !== id)
        throw new ApiError(422, 'VALIDATION_ERROR', 'Invalid payment event.');
      await db.transaction(async (trx) => {
        const inserted = await trx('core.webhook_events')
          .insert({ event_id: id })
          .onConflict('event_id')
          .ignore()
          .returning('event_id');
        if (!inserted.length) return;
        const { data, eventType } = event.data;
        if (eventType === 'RefundSucceeded') {
          const refund = await trx('core.booking_refunds')
            .where({ booking_id: data.bookingId })
            .forUpdate()
            .first();
          const binding = await trx('core.booking_payments')
            .where({ booking_id: data.bookingId })
            .first();
          if (
            !refund ||
            !binding ||
            data.paymentId !== binding.payment_id ||
            data.amount !== refund.amount ||
            (refund.refund_id && data.id !== refund.refund_id) ||
            data.status !== 'succeeded'
          )
            throw new ApiError(409, 'PAYMENT_CONFLICT', 'Refund does not match its booking.');
          await trx('core.booking_refunds')
            .where({ booking_id: data.bookingId })
            .whereNull('refunded_at')
            .update({ refund_id: data.id, refunded_at: trx.fn.now() });
        } else {
          // Nested transaction is a savepoint; inbox insertion and booking effects commit together.
          await createPaymentCoordinator(trx, {} as BankPaymentClient).apply(data);
        }
      });
      res.json({ success: true, data: { received: true }, meta: null });
    },
  );
  return router;
}
