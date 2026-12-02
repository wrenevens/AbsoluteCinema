import type { RequestHandler } from 'express';
import { createAuthenticate } from '../../src/middleware/auth.js';
import type { AuthUser, Role } from '../../src/modules/auth/auth.types.js';
import { createTokenService } from '../../src/modules/auth/token.service.js';

export const TEST_TOKEN_OPTIONS = {
  secret: 'test-only-access-token-secret-at-least-32-bytes',
  issuer: 'cinema-core-test',
  audience: 'cinema-client-test',
  accessTtlSeconds: 900,
};

export const tokens = createTokenService(TEST_TOKEN_OPTIONS);
export const authenticate: RequestHandler = createAuthenticate((token) =>
  tokens.verifyAccessToken(token),
);

export const CINEMA_A = '00000000-0000-4000-8000-000000000010';
export const CINEMA_B = '00000000-0000-4000-8000-000000000011';

const USER_IDS: Record<Role, string> = {
  admin: '00000000-0000-4000-8000-000000000001',
  manager: '00000000-0000-4000-8000-000000000002',
  staff: '00000000-0000-4000-8000-000000000003',
  customer: '00000000-0000-4000-8000-000000000004',
};

export async function bearer(
  role: Role,
  cinemaId: string | null = role === 'manager' || role === 'staff' ? CINEMA_A : null,
): Promise<string> {
  const user: AuthUser = { id: USER_IDS[role], role, cinemaId };
  return `Bearer ${await tokens.signAccessToken(user)}`;
}

export const ADMIN_AUTH = await bearer('admin');

/**
 * Router tests exercise CRUD behaviour as an admin by default. Pass
 * `auth: null` to send no Authorization header, or another bearer value.
 */
export function defaultAuthHeader(auth: string | null): RequestHandler {
  return (req, _res, next) => {
    if (auth && !req.headers.authorization) req.headers.authorization = auth;
    next();
  };
}
