import { randomUUID } from 'node:crypto';
import { errors as joseErrors, jwtVerify, SignJWT } from 'jose';
import { z } from 'zod';
import { ApiError } from '../../http/errors.js';
import { ROLES, type AuthUser } from './auth.types.js';

/** Algorithms accepted by verifyAccessToken. Anything else (including "none") is rejected. */
const ALGORITHM = 'HS256';

export const MIN_SECRET_BYTES = 32;

export type TokenServiceOptions = {
  secret: string;
  issuer: string;
  audience: string;
  accessTtlSeconds: number;
};

const claimsSchema = z.object({
  sub: z.uuid(),
  role: z.enum(ROLES),
  sid: z.uuid().optional(),
  cinemaId: z.uuid().nullable(),
});

export function createTokenService(options: TokenServiceOptions) {
  if (Buffer.byteLength(options.secret, 'utf8') < MIN_SECRET_BYTES) {
    throw new Error(`JWT signing secret must be at least ${MIN_SECRET_BYTES} bytes.`);
  }
  const key = new TextEncoder().encode(options.secret);

  return {
    accessTtlSeconds: options.accessTtlSeconds,

    async signAccessToken(user: AuthUser): Promise<string> {
      return new SignJWT({ role: user.role, cinemaId: user.cinemaId, sid: user.sessionId })
        .setProtectedHeader({ alg: ALGORITHM, typ: 'JWT' })
        .setSubject(user.id)
        .setIssuer(options.issuer)
        .setAudience(options.audience)
        .setIssuedAt()
        .setJti(randomUUID())
        .setExpirationTime(`${options.accessTtlSeconds}s`)
        .sign(key);
    },

    /** Verify signature, iss, aud, exp and algorithm. Throws a 401 ApiError on failure. */
    async verifyAccessToken(token: string): Promise<AuthUser> {
      let payload: unknown;
      try {
        ({ payload } = await jwtVerify(token, key, {
          algorithms: [ALGORITHM],
          issuer: options.issuer,
          audience: options.audience,
          requiredClaims: ['sub', 'exp', 'iat'],
        }));
      } catch (err) {
        if (err instanceof joseErrors.JWTExpired) {
          throw new ApiError(401, 'TOKEN_EXPIRED', 'Access token has expired.');
        }
        throw new ApiError(401, 'UNAUTHORIZED', 'Invalid access token.');
      }

      const claims = claimsSchema.safeParse(payload);
      if (!claims.success) {
        throw new ApiError(401, 'UNAUTHORIZED', 'Invalid access token.');
      }
      const { sub, role, cinemaId, sid } = claims.data;
      return { id: sub, role, cinemaId, ...(sid && { sessionId: sid }) };
    },
  };
}

export type TokenService = ReturnType<typeof createTokenService>;
