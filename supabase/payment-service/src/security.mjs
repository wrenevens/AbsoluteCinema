export class PaymentError extends Error {
  constructor(status, code, message) {
    super(message);
    this.status = status;
    this.code = code;
  }
}
export const uuid = (value) =>
  typeof value === 'string' &&
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value);
const encoder = new TextEncoder();
const bytes = (text) =>
  Uint8Array.from(atob(text.replaceAll('-', '+').replaceAll('_', '/')), (c) => c.charCodeAt(0));
export async function verifyServiceToken(token, jwks, scope, now = Date.now()) {
  try {
    if (!token || token.length > 8192) throw Error();
    const parts = token.split('.');
    if (parts.length !== 3) throw Error();
    const header = JSON.parse(new TextDecoder().decode(bytes(parts[0])));
    const claims = JSON.parse(new TextDecoder().decode(bytes(parts[1])));
    if (header.alg !== 'EdDSA' || header.typ !== 'JWT') throw Error();
    const jwk = jwks.keys.find(
      (key) => key.kid === header.kid && key.kty === 'OKP' && key.crv === 'Ed25519' && !key.d,
    );
    if (!jwk) throw Error();
    const key = await crypto.subtle.importKey('jwk', jwk, { name: 'Ed25519' }, false, ['verify']);
    if (
      !(await crypto.subtle.verify(
        'Ed25519',
        key,
        bytes(parts[2]),
        encoder.encode(parts.slice(0, 2).join('.')),
      ))
    )
      throw Error();
    const time = Math.floor(now / 1000);
    if (
      claims.iss !== 'core-service' ||
      claims.sub !== 'absolute-cinema-core' ||
      claims.aud !== 'payment-service' ||
      !Number.isInteger(claims.iat) ||
      !Number.isInteger(claims.exp) ||
      claims.iat > time + 5 ||
      claims.exp <= time ||
      claims.exp - claims.iat > 60 ||
      claims.exp <= claims.iat ||
      !uuid(claims.jti) ||
      !Array.isArray(claims.scope) ||
      !claims.scope.includes(scope)
    )
      throw Error();
    return claims.sub;
  } catch {
    throw new PaymentError(401, 'UNAUTHORIZED', 'Invalid service credentials.');
  }
}
export async function hmac(secret, value) {
  const key = await crypto.subtle.importKey(
    'raw',
    encoder.encode(secret),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign'],
  );
  return [...new Uint8Array(await crypto.subtle.sign('HMAC', key, encoder.encode(value)))]
    .map((x) => x.toString(16).padStart(2, '0'))
    .join('');
}
export async function secureEqual(a, b) {
  // Fixed-size digests avoid revealing credential length in the comparison loop.
  const digest = (value) => crypto.subtle.digest('SHA-256', encoder.encode(value || ''));
  const [x, y] = await Promise.all([digest(a), digest(b)]);
  let difference = 0;
  const left = new Uint8Array(x),
    right = new Uint8Array(y);
  for (let i = 0; i < left.length; i++) difference |= left[i] ^ right[i];
  return difference === 0;
}
export function validateCreate(body) {
  if (
    !uuid(body.bookingId) ||
    !Number.isInteger(body.amount) ||
    body.amount <= 0 ||
    body.amount > 2147483647 ||
    body.currency !== 'VND' ||
    typeof body.description !== 'string' ||
    !body.description.trim() ||
    body.description.length > 100 ||
    typeof body.expiresAt !== 'string' ||
    !/(Z|[+-]\d\d:\d\d)$/.test(body.expiresAt) ||
    !Number.isFinite(Date.parse(body.expiresAt)) ||
    Object.keys(body).some(
      (key) => !['bookingId', 'amount', 'currency', 'description', 'expiresAt'].includes(key),
    )
  ) {
    throw new PaymentError(422, 'VALIDATION_ERROR', 'Invalid checkout details.');
  }
  return {
    ...body,
    description: body.description.trim(),
    expiresAt: new Date(body.expiresAt).toISOString(),
  };
}
