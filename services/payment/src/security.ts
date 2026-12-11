import { createHmac, timingSafeEqual, createHash } from 'node:crypto';
import { decodeProtectedHeader, importJWK, jwtVerify, type JWK } from 'jose';
import { z } from 'zod';
import { PaymentError } from './errors.js';
export { PaymentError } from './errors.js';
export const uuid = (value: unknown): value is string => z.uuid().safeParse(value).success;
export async function verifyServiceToken(
  token: string | undefined,
  jwks: { keys: JWK[] },
  scope: string,
  now = Date.now(),
): Promise<string> {
  let granted: unknown;
  try {
    if (!token || token.length > 8192) throw Error();
    const header = decodeProtectedHeader(token);
    if (header.alg !== 'EdDSA' || header.typ !== 'JWT') throw Error();
    const jwk = jwks.keys.find(
      (k) => k.kid === header.kid && k.kty === 'OKP' && k.crv === 'Ed25519' && !k.d,
    );
    if (!jwk) throw Error();
    const { payload } = await jwtVerify(token, await importJWK(jwk, 'EdDSA'), {
      algorithms: ['EdDSA'],
      issuer: 'core-service',
      audience: 'payment-service',
      subject: 'absolute-cinema-core',
      currentDate: new Date(now),
      clockTolerance: 0,
      requiredClaims: ['iat', 'exp', 'jti', 'scope'],
    });
    if (
      !Number.isInteger(payload.iat) ||
      !Number.isInteger(payload.exp) ||
      payload.iat! > Math.floor(now / 1000) + 5 ||
      payload.exp! - payload.iat! > 60 ||
      payload.exp! <= payload.iat! ||
      !uuid(payload.jti) ||
      !Array.isArray(payload.scope)
    )
      throw Error();
    granted = payload.scope;
  } catch {
    throw new PaymentError(401, 'UNAUTHORIZED', 'Invalid service credentials.');
  }
  if (!(granted as unknown[]).includes(scope))
    throw new PaymentError(403, 'FORBIDDEN', 'Service scope does not permit this operation.');
  return 'absolute-cinema-core';
}
export async function hmac(secret: string, value: string): Promise<string> {
  return createHmac('sha256', secret).update(value).digest('hex');
}
export async function secureEqual(a: string | undefined, b: string | undefined): Promise<boolean> {
  const digest = (s: string | undefined) =>
    createHash('sha256')
      .update(s ?? '')
      .digest();
  return timingSafeEqual(digest(a), digest(b));
}
