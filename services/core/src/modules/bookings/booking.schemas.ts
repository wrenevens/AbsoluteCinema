import { z } from 'zod';

const seatIds = z
  .array(z.uuid())
  .min(1)
  .max(8)
  .refine((items) => new Set(items).size === items.length, 'Seat IDs must be unique.')
  .meta({ uniqueItems: true });
export const holdSchema = z.strictObject({ seatIds });
const contactEmailSchema = z
  .string()
  .trim()
  .max(254)
  .pipe(z.email())
  .transform((email) => email.toLowerCase())
  .meta({ format: 'email' });
const contactPhoneSchema = z
  .string()
  .trim()
  .regex(/^\+?[0-9](?:[ .-]?[0-9]){8,14}$/)
  .transform((phone) => phone.replace(/[^0-9]/g, ''));

export const checkoutSchema = z.strictObject({
  showtimeId: z.uuid(),
  seatIds,
  contactName: z
    .string()
    .trim()
    .min(1)
    .max(100)
    .refine((value) => !value.includes('\0')),
  contactEmail: contactEmailSchema,
  contactPhone: contactPhoneSchema.optional(),
  combos: z
    .array(z.strictObject({ comboId: z.uuid(), quantity: z.number().int().min(1).max(20) }))
    .max(20)
    .refine((items) => new Set(items.map(({ comboId }) => comboId)).size === items.length)
    .default([])
    .describe('Each comboId may appear only once.'),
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
  contactEmail: contactEmailSchema,
  contactPhone: contactPhoneSchema,
});
export type Checkout = z.infer<typeof checkoutSchema>;
export type BookingContactProof = z.infer<typeof lookupSchema>;
