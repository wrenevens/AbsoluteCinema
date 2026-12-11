import { z } from 'zod';

const money = z.number().int().positive().max(2147483647);
const timestamp = z.iso.datetime({ offset: true });
const qrSchema = z.object({ payload: z.string(), bankUrl: z.url({ protocol: /^https?$/ }) });
export const bankPaymentSchema = z.object({
  id: z.uuid(),
  bookingId: z.uuid(),
  amount: money,
  currency: z.literal('VND'),
  status: z.enum(['pending', 'succeeded', 'cancelled', 'expired']),
  expiresAt: timestamp,
  cancelRequested: z.boolean().optional(),
  bank: z.object({ status: z.string() }).nullable().optional(),
  qr: qrSchema.nullable().optional(),
});
export const bankRefundSchema = z.object({
  id: z.uuid(),
  paymentId: z.uuid(),
  bookingId: z.uuid(),
  amount: money,
  currency: z.literal('VND'),
  status: z.enum(['pending', 'succeeded']),
});

export const unsettledPaymentStatuses = ['requested', 'pending', 'reconciliation_pending'] as const;
export const paymentViewSchema = z.strictObject({
  status: z.enum([...unsettledPaymentStatuses, 'succeeded', 'cancelled', 'expired']),
  cancelRequested: z.boolean(),
  qr: qrSchema.nullable(),
});

const eventBase = z.object({
  eventId: z.uuid(),
  source: z.literal('payment-service'),
  version: z.literal(1),
  occurredAt: timestamp.optional(),
});

export const paymentEventSchema = z.discriminatedUnion('eventType', [
  eventBase.extend({
    eventType: z.literal('PaymentSucceeded'),
    data: bankPaymentSchema.extend({ status: z.literal('succeeded') }),
  }),
  eventBase.extend({
    eventType: z.literal('PaymentExpired'),
    data: bankPaymentSchema.extend({ status: z.literal('expired') }),
  }),
  eventBase.extend({
    eventType: z.literal('PaymentCancelled'),
    data: bankPaymentSchema.extend({ status: z.literal('cancelled') }),
  }),
  eventBase.extend({
    eventType: z.literal('RefundSucceeded'),
    data: bankRefundSchema.extend({ status: z.literal('succeeded') }),
  }),
]);

export const paymentEventHeaders = z.object({
  'X-Webhook-Timestamp': z.string().regex(/^\d+$/),
  'X-Webhook-Event-Id': z.uuid(),
  'X-Webhook-Signature': z.string().regex(/^v1=[a-f0-9]{64}$/),
});
