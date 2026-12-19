import type { Role } from './auth.types.js';

/**
 * Role-based permissions (docs/api/core-api.md section 7).
 *
 * Only permissions used by implemented routes are listed. Cinema-scoped
 * permissions (venues:write) must be combined with scopeToCinema() on the
 * route so a manager can only touch their own cinema.
 */
export const PERMISSIONS = [
  'chat:use',
  'cinemas:write',
  'venues:write',
  'genres:write',
  'movies:write',
  'combos:write',
  'booking-policy:manage',
  'showtimes:manage',
  'tickets:check-in',
  'tickets:roster',
  'bookings:read-operations',
  'bookings:cancel-operations',
  'reports:read',
  'seat-prices:write',
  'users:manage',
] as const;
export type Permission = (typeof PERMISSIONS)[number];

const ROLE_PERMISSIONS: Record<Role, readonly Permission[]> = {
  customer: ['chat:use'],
  staff: ['tickets:check-in', 'tickets:roster'],
  manager: [
    'venues:write',
    'showtimes:manage',
    'tickets:check-in',
    'tickets:roster',
    'bookings:read-operations',
    'reports:read',
  ],
  admin: PERMISSIONS,
};

export function hasPermission(role: Role, permission: Permission): boolean {
  return ROLE_PERMISSIONS[role]?.includes(permission) ?? false;
}
