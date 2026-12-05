import type { Role } from './auth.types.js';

/**
 * Role-based permissions (docs/api/core-api.md section 7).
 *
 * Only permissions used by implemented routes are listed. Cinema-scoped
 * permissions (venues:write) must be combined with scopeToCinema() on the
 * route so a manager can only touch their own cinema.
 */
export const PERMISSIONS = [
  'cinemas:write',
  'venues:write',
  'genres:write',
  'movies:write',
  'combos:write',
  'booking-policy:manage',
  'showtimes:manage',
  'tickets:check-in',
  'seat-prices:write',
  'users:manage',
] as const;
export type Permission = (typeof PERMISSIONS)[number];

const ROLE_PERMISSIONS: Record<Role, readonly Permission[]> = {
  customer: [],
  staff: ['tickets:check-in'],
  manager: ['venues:write', 'showtimes:manage', 'tickets:check-in'],
  admin: PERMISSIONS,
};

export function hasPermission(role: Role, permission: Permission): boolean {
  return ROLE_PERMISSIONS[role]?.includes(permission) ?? false;
}
