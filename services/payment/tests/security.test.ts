import { beforeAll, expect, test } from 'vitest';
import { randomUUID } from 'node:crypto';
import { generateKeyPair, exportJWK, SignJWT, type JWK } from 'jose';
import { verifyServiceToken } from '../src/security.js';

let keys: Awaited<ReturnType<typeof generateKeyPair>>, jwks: { keys: JWK[] };
beforeAll(async () => {
  keys = await generateKeyPair('EdDSA', { crv: 'Ed25519', extractable: true });
  jwks = { keys: [{ ...(await exportJWK(keys.publicKey)), kid: 'core-test' }] };
});
async function token(overrides: Record<string, unknown> = {}, kid = 'core-test') {
  const now = Math.floor(Date.now() / 1000);
  return new SignJWT({
    iss: 'core-service',
    sub: 'absolute-cinema-core',
    aud: 'payment-service',
    iat: now,
    exp: now + 60,
    jti: randomUUID(),
    scope: ['payments:create'],
    ...overrides,
  })
    .setProtectedHeader({ alg: 'EdDSA', typ: 'JWT', kid })
    .sign(keys.privateKey);
}
test('accepts a valid scoped Ed25519 service token', async () => {
  expect(await verifyServiceToken(await token(), jwks, 'payments:create')).toBe(
    'absolute-cinema-core',
  );
});
test.each([
  [
    'expired',
    { iat: Math.floor(Date.now() / 1000) - 120, exp: Math.floor(Date.now() / 1000) - 60 },
  ],
  ['excessive lifetime', { exp: Math.floor(Date.now() / 1000) + 120 }],
  [
    'future issued-at',
    { iat: Math.floor(Date.now() / 1000) + 30, exp: Math.floor(Date.now() / 1000) + 60 },
  ],
  ['wrong issuer', { iss: 'attacker' }],
  ['wrong audience', { aud: 'bank' }],
  ['wrong subject', { sub: 'other-service' }],
  ['invalid replay ID', { jti: 'not-a-uuid' }],
])('rejects %s tokens', async (_name, override) => {
  await expect(
    verifyServiceToken(await token(override), jwks, 'payments:create'),
  ).rejects.toMatchObject({ status: 401, code: 'UNAUTHORIZED' });
});
test('rejects a tampered signature', async () => {
  const signed = await token(),
    parts = signed.split('.');
  parts[2] = (parts[2][0] === 'A' ? 'B' : 'A') + parts[2].slice(1);
  await expect(verifyServiceToken(parts.join('.'), jwks, 'payments:create')).rejects.toMatchObject({
    status: 401,
  });
});
test('rejects an unknown signing key ID', async () => {
  await expect(
    verifyServiceToken(await token({}, 'unknown'), jwks, 'payments:create'),
  ).rejects.toMatchObject({ status: 401 });
});
test('distinguishes insufficient scope from invalid authentication', async () => {
  await expect(
    verifyServiceToken(await token({ scope: ['payments:read'] }), jwks, 'payments:create'),
  ).rejects.toMatchObject({ status: 403, code: 'FORBIDDEN' });
});
