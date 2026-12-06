import { z } from 'zod';

const seatIds = z
  .array(z.uuid())
  .min(1)
  .max(8)
  .refine((items) => new Set(items).size === items.length, 'Seat IDs must be unique.');
export const holdSchema = z.strictObject({ seatIds });
export const checkoutSchema = z.strictObject({
  showtimeId: z.uuid(),
  seatIds,
  contactName: z
    .string()
    .trim()
    .min(1)
    .max(100)
    .refine((value) => !value.includes('\0')),
  contactEmail: z
    .email()
    .max(254)
    .transform((value) => value.toLowerCase()),
  combos: z
    .array(z.strictObject({ comboId: z.uuid(), quantity: z.number().int().min(1).max(20) }))
    .max(20)
    .refine((items) => new Set(items.map(({ comboId }) => comboId)).size === items.length)
    .default([]),
});
export const sessionSchema = z.string().regex(/^[A-Za-z0-9_-]{43}$/);
export const identifier = z.uuid();
const bookingCodeSchema = z
  .string()
  .trim()
  .toUpperCase()
  .regex(/^[0-9A-HJKMNP-TV-Z]{10}$/);
export const lookupSchema = z.strictObject({
  code: bookingCodeSchema,
  contactEmail: z
    .email()
    .max(254)
    .transform((value) => value.toLowerCase()),
});
export const ownerLookupSchema = z.strictObject({ bookingCode: bookingCodeSchema });
export type Checkout = z.infer<typeof checkoutSchema>;
