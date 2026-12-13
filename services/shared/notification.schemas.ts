import { z } from 'zod';

const date = z.iso.datetime({ offset: true });
export const ticketDetails = z
  .strictObject({
    bookingId: z.uuid(),
    bookingCode: z.string().regex(/^[0-9A-HJKMNP-TV-Z]{10}$/),
    movieTitle: z.string().min(1).max(300),
    cinemaName: z.string().min(1).max(300),
    auditoriumName: z.string().min(1).max(300),
    startsAt: date,
    endsAt: date.optional(),
    seats: z
      .array(
        z.strictObject({ rowNo: z.number().int().positive(), colNo: z.number().int().positive() }),
      )
      .min(1)
      .max(8),
    amount: z.number().int().min(0).max(2147483647),
    currency: z.literal('VND'),
    qrToken: z
      .string()
      .regex(/^[a-f0-9]{64}$/)
      .optional(),
    bankUrl: z.url().optional(),
  })
  .refine((d) => !d.endsAt || Date.parse(d.endsAt) > Date.parse(d.startsAt), { path: ['endsAt'] });
const base = { eventId: z.uuid(), to: z.email().max(254), expiresAt: date };
export const notificationSchema = z.discriminatedUnion('type', [
  z.strictObject({
    ...base,
    type: z.literal('email_verification'),
    data: z.strictObject({ link: z.url() }),
  }),
  z.strictObject({
    ...base,
    type: z.literal('password_reset'),
    data: z.strictObject({ link: z.url() }),
  }),
  z.strictObject({
    ...base,
    type: z.literal('payment_requested'),
    data: ticketDetails.refine((d) => !!d.bankUrl, { path: ['bankUrl'] }),
  }),
  z.strictObject({
    ...base,
    type: z.literal('ticket_issued'),
    data: ticketDetails
      .safeExtend({ showtimeId: z.uuid().optional().describe('Enables an AC1 check-in code') })
      .refine((d) => !!d.qrToken, { path: ['qrToken'] }),
  }),
  ...(
    [
      'payment_expired',
      'booking_cancelled',
      'refund_requested',
      'refund_completed',
      'refund_attention',
    ] as const
  ).map((type) => z.strictObject({ ...base, type: z.literal(type), data: ticketDetails })),
]);
export type Notification = z.infer<typeof notificationSchema>;
