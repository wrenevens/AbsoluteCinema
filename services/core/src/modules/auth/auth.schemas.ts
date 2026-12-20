import { z } from 'zod';

/** bcrypt only uses the first 72 bytes of a password; longer input is rejected. */
const BCRYPT_MAX_BYTES = 72;

export const emailSchema = z.string().trim().toLowerCase().max(254).pipe(z.email());
const fullNameSchema = z.string().trim().min(1).max(100);
const phoneNumberSchema = z
  .string()
  .trim()
  .regex(/^[0-9]{9,15}$/, 'Phone number must contain 9 to 15 digits.');

export const passwordSchema = z
  .string()
  .min(8, 'Password must be at least 8 characters.')
  .refine((value) => Buffer.byteLength(value, 'utf8') <= BCRYPT_MAX_BYTES, {
    message: `Password must be at most ${BCRYPT_MAX_BYTES} bytes.`,
  })
  .refine((value) => /\p{L}/u.test(value) && /\p{N}/u.test(value), {
    message: 'Password must contain at least one letter and one digit.',
  });

/** 32 random bytes, base64url without padding. */
export const opaqueTokenSchema = z.string().regex(/^[A-Za-z0-9_-]{43}$/, 'Invalid token.');

export const registerBodySchema = z
  .object({
    email: emailSchema,
    password: passwordSchema,
    fullName: fullNameSchema.nullable().optional(),
    phoneNumber: phoneNumberSchema.nullable().optional(),
  })
  .strict();

export const updateProfileBodySchema = z
  .object({
    fullName: fullNameSchema.optional(),
    phoneNumber: phoneNumberSchema.nullable().optional(),
  })
  .strict()
  .refine(
    ({ fullName, phoneNumber }) => fullName !== undefined || phoneNumber !== undefined,
    'Provide a full name or phone number.',
  );

export type UpdateProfileBody = z.infer<typeof updateProfileBodySchema>;

export const loginBodySchema = z
  .object({
    email: emailSchema,
    // Login does not enforce the password policy: it only compares.
    password: z.string().min(1).max(1024),
  })
  .strict();

export const emailOnlyBodySchema = z.object({ email: emailSchema }).strict();

export const verifyEmailBodySchema = z.object({ token: opaqueTokenSchema }).strict();

export const resetPasswordBodySchema = z
  .object({ token: opaqueTokenSchema, newPassword: passwordSchema })
  .strict();

export const changePasswordBodySchema = z
  .object({
    currentPassword: z.string().min(1).max(1024),
    newPassword: passwordSchema,
  })
  .strict()
  .refine((body) => body.currentPassword !== body.newPassword, {
    path: ['newPassword'],
    message: 'New password must differ from the current password.',
  });

export type RegisterBody = z.infer<typeof registerBodySchema>;
