import express, { type RequestHandler } from 'express';
import { SignJWT } from 'jose';
import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { errorHandler } from '../src/http/errors.js';
import { authorize, scopeToCinema, verifyResourceOwnership } from '../src/middleware/auth.js';
import { createTokenService } from '../src/modules/auth/token.service.js';
import {
  authenticate,
  bearer,
  CINEMA_A,
  CINEMA_B,
  TEST_TOKEN_OPTIONS,
  tokens,
} from './helpers/auth.js';

const ADMIN_ID = '00000000-0000-4000-8000-000000000001';
const key = new TextEncoder().encode(TEST_TOKEN_OPTIONS.secret);

function b64url(value: object): string {
  return Buffer.from(JSON.stringify(value)).toString('base64url');
}

function appWith(...guards: RequestHandler[]) {
  const app = express();
  app.use((_req, res, next) => {
    res.locals.requestId = 'req-test';
    next();
  });
  app.get('/protected/:cinemaId', authenticate, ...guards, (req, res) => {
    res.json({ user: req.user });
  });
  app.use(errorHandler);
  return app;
}

describe('token service', () => {
  it('round-trips a user through sign and verify', async () => {
    const user = { id: ADMIN_ID, role: 'manager' as const, cinemaId: CINEMA_A };
    const token = await tokens.signAccessToken(user);
    await expect(tokens.verifyAccessToken(token)).resolves.toEqual(user);
  });

  it('refuses signing secrets shorter than 32 bytes', () => {
    expect(() => createTokenService({ ...TEST_TOKEN_OPTIONS, secret: 'too-short' })).toThrow();
  });

  it('rejects expired tokens with TOKEN_EXPIRED', async () => {
    const token = await new SignJWT({ role: 'admin', cinemaId: null })
      .setProtectedHeader({ alg: 'HS256' })
      .setSubject(ADMIN_ID)
      .setIssuer(TEST_TOKEN_OPTIONS.issuer)
      .setAudience(TEST_TOKEN_OPTIONS.audience)
      .setIssuedAt(Math.floor(Date.now() / 1000) - 3600)
      .setExpirationTime(Math.floor(Date.now() / 1000) - 60)
      .sign(key);
    await expect(tokens.verifyAccessToken(token)).rejects.toMatchObject({
      status: 401,
      code: 'TOKEN_EXPIRED',
    });
  });

  it('rejects alg "none" tokens', async () => {
    const now = Math.floor(Date.now() / 1000);
    const token = `${b64url({ alg: 'none', typ: 'JWT' })}.${b64url({
      sub: ADMIN_ID,
      role: 'admin',
      cinemaId: null,
      iss: TEST_TOKEN_OPTIONS.issuer,
      aud: TEST_TOKEN_OPTIONS.audience,
      iat: now,
      exp: now + 600,
    })}.`;
    await expect(tokens.verifyAccessToken(token)).rejects.toMatchObject({
      status: 401,
      code: 'UNAUTHORIZED',
    });
  });

  it('rejects a modified payload (role escalation)', async () => {
    const token = await tokens.signAccessToken({ id: ADMIN_ID, role: 'customer', cinemaId: null });
    const [header, payload, signature] = token.split('.');
    const claims = JSON.parse(Buffer.from(payload, 'base64url').toString());
    const forged = `${header}.${b64url({ ...claims, role: 'admin' })}.${signature}`;
    await expect(tokens.verifyAccessToken(forged)).rejects.toMatchObject({ status: 401 });
  });

  it('rejects tokens for another audience or issuer', async () => {
    const other = createTokenService({ ...TEST_TOKEN_OPTIONS, audience: 'payment-service' });
    const wrongAud = await other.signAccessToken({ id: ADMIN_ID, role: 'admin', cinemaId: null });
    await expect(tokens.verifyAccessToken(wrongAud)).rejects.toMatchObject({ status: 401 });

    const otherIss = createTokenService({ ...TEST_TOKEN_OPTIONS, issuer: 'evil' });
    const wrongIss = await otherIss.signAccessToken({
      id: ADMIN_ID,
      role: 'admin',
      cinemaId: null,
    });
    await expect(tokens.verifyAccessToken(wrongIss)).rejects.toMatchObject({ status: 401 });
  });

  it('rejects tokens signed with another key', async () => {
    const other = createTokenService({ ...TEST_TOKEN_OPTIONS, secret: 'x'.repeat(40) });
    const token = await other.signAccessToken({ id: ADMIN_ID, role: 'admin', cinemaId: null });
    await expect(tokens.verifyAccessToken(token)).rejects.toMatchObject({ status: 401 });
  });

  it('rejects tokens with an unknown role claim', async () => {
    const token = await new SignJWT({ role: 'superuser', cinemaId: null })
      .setProtectedHeader({ alg: 'HS256' })
      .setSubject(ADMIN_ID)
      .setIssuer(TEST_TOKEN_OPTIONS.issuer)
      .setAudience(TEST_TOKEN_OPTIONS.audience)
      .setIssuedAt()
      .setExpirationTime('5m')
      .sign(key);
    await expect(tokens.verifyAccessToken(token)).rejects.toMatchObject({ status: 401 });
  });
});

describe('authenticate', () => {
  it('requires a Bearer token', async () => {
    const res = await request(appWith()).get(`/protected/${CINEMA_A}`);
    expect(res.status).toBe(401);
    expect(res.body.error.code).toBe('UNAUTHORIZED');
    expect(res.body.meta.requestId).toBe('req-test');
  });

  it('rejects non-Bearer schemes', async () => {
    const res = await request(appWith())
      .get(`/protected/${CINEMA_A}`)
      .set('Authorization', 'Basic YWRtaW46YWRtaW4=');
    expect(res.status).toBe(401);
  });

  it('populates req.user from a valid token', async () => {
    const res = await request(appWith())
      .get(`/protected/${CINEMA_A}`)
      .set('Authorization', await bearer('admin'));
    expect(res.status).toBe(200);
    expect(res.body.user).toEqual({ id: ADMIN_ID, role: 'admin', cinemaId: null });
  });
});

describe('authorize', () => {
  it('allows a role holding the permission', async () => {
    const res = await request(appWith(authorize('venues:write')))
      .get(`/protected/${CINEMA_A}`)
      .set('Authorization', await bearer('manager'));
    expect(res.status).toBe(200);
  });

  it('returns 403 for a role without the permission', async () => {
    const res = await request(appWith(authorize('cinemas:write')))
      .get(`/protected/${CINEMA_A}`)
      .set('Authorization', await bearer('manager'));
    expect(res.status).toBe(403);
    expect(res.body.error.code).toBe('FORBIDDEN');
  });

  it('fails closed without authenticate()', async () => {
    const app = express();
    app.get('/x', authorize('cinemas:write'), (_req, res) => {
      res.json({ ok: true });
    });
    app.use(errorHandler);
    const res = await request(app).get('/x');
    expect(res.status).toBe(401);
  });
});

describe('scopeToCinema', () => {
  it('allows a manager inside their cinema', async () => {
    const res = await request(appWith(scopeToCinema('cinemaId')))
      .get(`/protected/${CINEMA_A}`)
      .set('Authorization', await bearer('manager', CINEMA_A));
    expect(res.status).toBe(200);
  });

  it('conceals other cinemas with 404', async () => {
    const res = await request(appWith(scopeToCinema('cinemaId')))
      .get(`/protected/${CINEMA_B}`)
      .set('Authorization', await bearer('manager', CINEMA_A));
    expect(res.status).toBe(404);
  });

  it('lets admins through without a cinema', async () => {
    const res = await request(appWith(scopeToCinema('cinemaId')))
      .get(`/protected/${CINEMA_B}`)
      .set('Authorization', await bearer('admin'));
    expect(res.status).toBe(200);
  });

  it('rejects users without a cinema scope', async () => {
    const res = await request(appWith(scopeToCinema('cinemaId')))
      .get(`/protected/${CINEMA_A}`)
      .set('Authorization', await bearer('customer'));
    expect(res.status).toBe(403);
  });
});

describe('verifyResourceOwnership', () => {
  it('returns 404 for another user resource and passes the owner', async () => {
    const guard = verifyResourceOwnership(() => '00000000-0000-4000-8000-000000000004');
    const customer = await request(appWith(guard))
      .get(`/protected/${CINEMA_A}`)
      .set('Authorization', await bearer('customer'));
    const manager = await request(appWith(guard))
      .get(`/protected/${CINEMA_A}`)
      .set('Authorization', await bearer('manager'));

    expect(customer.status).toBe(200);
    expect(manager.status).toBe(404);
  });
});
