export const ROLES = ['customer', 'staff', 'manager', 'admin'] as const;
export type Role = (typeof ROLES)[number];

/** Roles whose permissions are limited to one cinema (auth.user_roles.cinema_id). */
export const CINEMA_SCOPED_ROLES: readonly Role[] = ['staff', 'manager'];

/** Identity attached to req.user by authenticate(). Built only from a verified token. */
export type AuthUser = {
  id: string;
  role: Role;
  sessionId?: string;
  cinemaId: string | null;
};
