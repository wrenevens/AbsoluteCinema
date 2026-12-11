import { z } from 'zod';
import { extendZodWithOpenApi } from '@asteasolutions/zod-to-openapi';
extendZodWithOpenApi(z);
export const uuidSchema = z.uuid();
export const moneySchema = z.number().int().min(1).max(2147483647);
export const createPaymentSchema = z.strictObject({
  bookingId: uuidSchema,
  amount: moneySchema,
  currency: z.literal('VND'),
  description: z.string().trim().min(1).max(100),
  expiresAt: z.iso.datetime({ offset: true }).transform((value) => new Date(value).toISOString()),
});
export const refundRequestSchema = z.strictObject({
  amount: moneySchema,
  reason: z.string().trim().min(3).max(200),
});
export const emptySchema = z.strictObject({});
export const bankStatusSchema = z.object({
  id: uuidSchema.optional(),
  status: z.string(),
  amount: z.string().optional(),
  currency: z.string().optional(),
  description: z.string().optional(),
  expiresAt: z.string().optional(),
  journalId: uuidSchema.nullable().optional(),
});
export const paymentSchema = z.object({
  id: uuidSchema,
  bookingId: uuidSchema,
  amount: moneySchema,
  currency: z.literal('VND'),
  status: z.enum(['pending', 'succeeded', 'expired', 'cancelled']),
  expiresAt: z.string(),
  createdAt: z.string(),
  cancelRequested: z.boolean(),
  provider: z.literal('ap-bank'),
  providerReference: uuidSchema,
  bank: bankStatusSchema.nullable(),
  succeededAt: z.string().nullable(),
  qr: z.object({ payload: z.string(), bankUrl: z.url() }).nullable(),
});
export const refundSchema = z.object({
  id: uuidSchema,
  paymentId: uuidSchema,
  bookingId: uuidSchema,
  amount: moneySchema,
  currency: z.literal('VND'),
  status: z.enum(['pending', 'succeeded']),
  createdAt: z.string(),
  succeededAt: z.string().nullable(),
});
export const errorSchema = z.object({
  success: z.literal(false),
  error: z.object({ code: z.string(), message: z.string(), details: z.unknown() }),
  meta: z.object({ requestId: z.string().nullable() }),
});
export const envelope = <T extends z.ZodType>(data: T) =>
  z.object({ success: z.literal(true), data, meta: z.null() });
