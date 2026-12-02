import { z } from 'zod';
import { ROLES } from '../auth/auth.types.js';

export const userIdParamSchema = z.object({ userId: z.uuid() });

export const listUsersQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
  search: z.string().trim().min(1).max(100).optional(),
  role: z.enum(ROLES).optional(),
  cinemaId: z.uuid().optional(),
  sortBy: z.enum(['email', 'createdAt']).default('createdAt'),
  sortOrder: z.enum(['asc', 'desc']).default('desc'),
});

/** Staff and managers need a cinema; customers and admins must not have one. */
export const setRoleBodySchema = z
  .object({
    role: z.enum(ROLES),
    cinemaId: z.uuid().nullable().optional(),
  })
  .strict()
  .superRefine((body, ctx) => {
    const scoped = body.role === 'staff' || body.role === 'manager';
    if (scoped && !body.cinemaId) {
      ctx.addIssue({
        code: 'custom',
        path: ['cinemaId'],
        message: `cinemaId is required for role ${body.role}.`,
      });
    }
    if (!scoped && body.cinemaId) {
      ctx.addIssue({
        code: 'custom',
        path: ['cinemaId'],
        message: `cinemaId must be null for role ${body.role}.`,
      });
    }
  });

export type ListUsersQuery = z.infer<typeof listUsersQuerySchema>;
export type SetRoleBody = z.infer<typeof setRoleBodySchema>;

/** Admin view of an account. Never includes password_hash or token hashes. */
export type UserDto = {
  id: string;
  email: string;
  emailVerified: boolean;
  locked: boolean;
  role: (typeof ROLES)[number];
  cinemaId: string | null;
  fullName: string | null;
  createdAt: string;
};
