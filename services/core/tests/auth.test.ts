import bcrypt from 'bcryptjs';
import express from 'express';
import request from 'supertest';
import { describe, expect, it, vi } from 'vitest';
import { errorHandler } from '../src/http/errors.js';
import { hashToken } from '../src/modules/auth/auth.crypto.js';
import type { AuthMailer } from '../src/modules/auth/auth.mailer.js';
import type { AccountRecord, AuthRepository } from '../src/modules/auth/auth.repository.js';
import {
  createAuthRouter,
  REFRESH_COOKIE_NAME,
  type AuthRouterOptions,
} from '../src/modules/auth/auth.router.js';
import { createAuthService } from '../src/modules/auth/auth.service.js';
import { authenticate, bearer, tokens } from './helpers/auth.js';

const ORIGIN = 'http://localhost:5173';
const USER_ID = '00000000-0000-4000-8000-000000000004';
const PASSWORD = 'Passw0rd!';
const ROUNDS = 4;
const passwordHash = bcrypt.hashSync(PASSWORD, ROUNDS);
const VALID_TOKEN = 'a'.repeat(43);

const account: AccountRecord = {
  userId: USER_ID,
  email: 'customer@cinema.local',
  passwordHash,
  emailVerified: true,
  locked: false,
  role: 'customer',
  cinemaId: null,
};

function makeRepo(overrides: Partial<AuthRepository> = {}): AuthRepository {
  return {
    cleanupExpiredRegistrations: vi.fn().mockResolvedValue(0),
    findAccountByEmail: vi.fn().mockResolvedValue(account),
    findAccountById: vi.fn().mockResolvedValue(account),
    createCustomer: vi
      .fn()
      .mockResolvedValue({ id: USER_ID, createdAt: '2026-12-01T00:00:00.000Z' }),
    getProfile: vi.fn().mockResolvedValue({
      id: USER_ID,
      email: account.email,
      emailVerified: true,
      role: 'customer',
      cinemaId: null,
      fullName: 'Demo Customer',
      phoneNumber: null,
      dateOfBirth: null,
      createdAt: '2026-12-01T00:00:00.000Z',
    }),
    updateProfile: vi.fn().mockResolvedValue(undefined),
    insertRefreshToken: vi.fn().mockResolvedValue(undefined),
    isSessionActive: vi.fn().mockResolvedValue(true),
    rotateRefreshToken: vi
      .fn()
      .mockResolvedValue({ status: 'rotated', account, familyId: USER_ID }),
    revokeFamilyByTokenHash: vi.fn().mockResolvedValue(undefined),
    replaceOneTimeToken: vi.fn().mockResolvedValue(true),
    verifyEmail: vi.fn().mockResolvedValue(true),
    resetPassword: vi.fn().mockResolvedValue(true),
    changePassword: vi.fn().mockResolvedValue(undefined),
    ...overrides,
  } as AuthRepository;
}

function makeMailer(): AuthMailer {
  return {
    sendEmailVerification: vi.fn().mockResolvedValue(undefined),
    sendPasswordReset: vi.fn().mockResolvedValue(undefined),
  };
}

function makeApp(
  repo = makeRepo(),
  mailer = makeMailer(),
  options: Partial<AuthRouterOptions> = {},
) {
  const service = createAuthService({
    repo,
    tokens,
    mailer,
    appBaseUrl: ORIGIN,
    refreshTtlSeconds: 7 * 24 * 3600,
    bcryptRounds: ROUNDS,
  });
  const app = express();
  app.use(express.json());
  app.use((_req, res, next) => {
    res.locals.requestId = 'req-test';
    next();
  });
  app.use(
    '/api/v1/auth',
    createAuthRouter(service, {
      authenticate,
      allowedOrigins: [ORIGIN],
      secureCookie: true,
      ...options,
    }),
  );
  app.use(errorHandler);
  return app;
}

function refreshCookie(res: request.Response): string | undefined {
  const cookies = ([] as string[]).concat(res.headers['set-cookie'] ?? []);
  return cookies.find((cookie) => cookie.startsWith(`${REFRESH_COOKIE_NAME}=`));
}

describe('POST /api/v1/auth/register', () => {
  it('creates a customer, normalizes the email and sends a verification link', async () => {
    const repo = makeRepo();
    const mailer = makeMailer();
    const res = await request(makeApp(repo, mailer))
      .post('/api/v1/auth/register')
      .send({ email: '  New.User@Example.COM ', password: PASSWORD, fullName: 'New User' });

    expect(res.status).toBe(201);
    expect(res.body.data).toEqual({
      id: USER_ID,
      email: 'new.user@example.com',
      emailVerified: false,
      createdAt: '2026-12-01T00:00:00.000Z',
    });
    const input = vi.mocked(repo.createCustomer).mock.calls[0][0];
    expect(input.email).toBe('new.user@example.com');
    expect(input.passwordHash).not.toBe(PASSWORD);
    expect(await bcrypt.compare(PASSWORD, input.passwordHash)).toBe(true);

    // Only the hash is stored; the raw token goes into the email link.
    expect(repo.replaceOneTimeToken).not.toHaveBeenCalled();
    const link = new URL(vi.mocked(mailer.sendEmailVerification).mock.calls[0][1]);
    expect(link.origin + link.pathname).toBe(`${ORIGIN}/verify-email`);
    expect(hashToken(link.searchParams.get('token')!)).toBe(input.verificationTokenHash);
  });

  it('rejects weak passwords with 422', async () => {
    const res = await request(makeApp())
      .post('/api/v1/auth/register')
      .send({ email: 'a@example.com', password: 'password' });

    expect(res.status).toBe(422);
    expect(res.body.error.code).toBe('VALIDATION_ERROR');
  });

  it.each(['012345678', '0901234567', '012345678901234'])(
    'accepts a phone number containing 9 to 15 digits (%s)',
    async (phoneNumber) => {
      const repo = makeRepo();
      const res = await request(makeApp(repo))
        .post('/api/v1/auth/register')
        .send({ email: 'a@example.com', password: PASSWORD, phoneNumber: ` ${phoneNumber} ` });

      expect(res.status).toBe(201);
      expect(repo.createCustomer).toHaveBeenCalledWith(expect.objectContaining({ phoneNumber }));
    },
  );

  it.each([
    '12345678',
    '1234567890123456',
    '090123abc7',
    '+84901234567',
    '090 123 4567',
    '',
    901234567,
  ])('rejects an invalid phone number (%s) before creating a customer', async (phoneNumber) => {
    const repo = makeRepo();
    const res = await request(makeApp(repo))
      .post('/api/v1/auth/register')
      .send({ email: 'a@example.com', password: PASSWORD, phoneNumber });

    expect(res.status).toBe(422);
    expect(res.body.error).toMatchObject({
      code: 'VALIDATION_ERROR',
      details: expect.arrayContaining([expect.objectContaining({ field: 'phoneNumber' })]),
    });
    expect(repo.createCustomer).not.toHaveBeenCalled();
  });

  it('rejects passwords longer than 72 bytes', async () => {
    const res = await request(makeApp())
      .post('/api/v1/auth/register')
      .send({ email: 'a@example.com', password: `a1${'é'.repeat(40)}` });
    expect(res.status).toBe(422);
  });

  it('rejects client-supplied roles (unknown fields)', async () => {
    const res = await request(makeApp())
      .post('/api/v1/auth/register')
      .send({ email: 'a@example.com', password: PASSWORD, role: 'admin' });
    expect(res.status).toBe(422);
  });

  it('maps a duplicate email to 409 DUPLICATE_RESOURCE', async () => {
    const repo = makeRepo({
      createCustomer: vi.fn().mockRejectedValue(Object.assign(new Error('dup'), { code: '23505' })),
    });
    const res = await request(makeApp(repo))
      .post('/api/v1/auth/register')
      .send({ email: 'a@example.com', password: PASSWORD });

    expect(res.status).toBe(409);
    expect(res.body.error.code).toBe('DUPLICATE_RESOURCE');
  });
});

describe('POST /api/v1/auth/login', () => {
  it('returns an access token and sets a hardened refresh cookie', async () => {
    const repo = makeRepo();
    const res = await request(makeApp(repo))
      .post('/api/v1/auth/login')
      .send({ email: 'Customer@Cinema.local', password: PASSWORD });

    expect(res.status).toBe(200);
    expect(res.headers['cache-control']).toBe('no-store');
    expect(res.body.data).toEqual({
      accessToken: expect.any(String),
      sessionId: expect.any(String),
      tokenType: 'Bearer',
      expiresIn: 900,
    });
    expect(JSON.stringify(res.body)).not.toContain('refresh');
    await expect(tokens.verifyAccessToken(res.body.data.accessToken)).resolves.toEqual({
      id: USER_ID,
      role: 'customer',
      cinemaId: null,
      sessionId: res.body.data.sessionId,
    });

    const cookie = refreshCookie(res)!;
    expect(cookie).toMatch(/HttpOnly/);
    expect(cookie).toMatch(/Secure/);
    expect(cookie).toMatch(/SameSite=Strict/);
    expect(cookie).toMatch(/Path=\/api\/v1\/auth/);

    const raw = decodeURIComponent(cookie.split(';')[0].split('=')[1]);
    const stored = vi.mocked(repo.insertRefreshToken).mock.calls[0][0];
    expect(stored.tokenHash).toBe(hashToken(raw));
    expect(stored.tokenHash).not.toBe(raw);
  });

  it('returns 401 INVALID_CREDENTIALS for a wrong password', async () => {
    const res = await request(makeApp())
      .post('/api/v1/auth/login')
      .send({ email: account.email, password: 'Wrong1234' });

    expect(res.status).toBe(401);
    expect(res.body.error.code).toBe('INVALID_CREDENTIALS');
    expect(refreshCookie(res)).toBeUndefined();
  });

  it('returns the same error for an unknown email', async () => {
    const repo = makeRepo({ findAccountByEmail: vi.fn().mockResolvedValue(null) });
    const res = await request(makeApp(repo))
      .post('/api/v1/auth/login')
      .send({ email: 'nobody@example.com', password: PASSWORD });

    expect(res.status).toBe(401);
    expect(res.body.error.code).toBe('INVALID_CREDENTIALS');
  });

  it('refuses unverified accounts with 403 EMAIL_NOT_VERIFIED', async () => {
    const repo = makeRepo({
      findAccountByEmail: vi.fn().mockResolvedValue({ ...account, emailVerified: false }),
    });
    const res = await request(makeApp(repo))
      .post('/api/v1/auth/login')
      .send({ email: account.email, password: PASSWORD });

    expect(res.status).toBe(403);
    expect(res.body.error.code).toBe('EMAIL_NOT_VERIFIED');
  });

  it('refuses locked accounts with 403 ACCOUNT_LOCKED', async () => {
    const repo = makeRepo({
      findAccountByEmail: vi.fn().mockResolvedValue({ ...account, locked: true }),
    });
    const res = await request(makeApp(repo))
      .post('/api/v1/auth/login')
      .send({ email: account.email, password: PASSWORD });

    expect(res.status).toBe(403);
    expect(res.body.error.code).toBe('ACCOUNT_LOCKED');
  });

  it('rate limits repeated failures with 429', async () => {
    const app = makeApp(makeRepo(), makeMailer(), {
      rateLimits: { login: { windowMs: 60_000, limit: 2, skipSuccessfulRequests: true } },
    });
    const attempt = () =>
      request(app).post('/api/v1/auth/login').send({ email: account.email, password: 'Wrong1234' });

    expect((await attempt()).status).toBe(401);
    expect((await attempt()).status).toBe(401);
    const blocked = await attempt();
    expect(blocked.status).toBe(429);
    expect(blocked.body.error.code).toBe('RATE_LIMIT_EXCEEDED');
  });
});

describe('POST /api/v1/auth/refresh', () => {
  it('rotates the refresh token from a trusted origin', async () => {
    const repo = makeRepo();
    const res = await request(makeApp(repo))
      .post('/api/v1/auth/refresh')
      .set('Origin', ORIGIN)
      .set('Cookie', `${REFRESH_COOKIE_NAME}=old-token`);

    expect(res.status).toBe(200);
    expect(res.body.data.tokenType).toBe('Bearer');
    const [presented, next] = vi.mocked(repo.rotateRefreshToken).mock.calls[0];
    expect(presented).toBe(hashToken('old-token'));
    const raw = decodeURIComponent(refreshCookie(res)!.split(';')[0].split('=')[1]);
    expect(next.tokenHash).toBe(hashToken(raw));
    expect(raw).not.toBe('old-token');
  });

  it('issues the access token with the role read during rotation', async () => {
    const manager = {
      ...account,
      role: 'manager' as const,
      cinemaId: '00000000-0000-4000-8000-000000000010',
    };
    const repo = makeRepo({
      rotateRefreshToken: vi
        .fn()
        .mockResolvedValue({ status: 'rotated', account: manager, familyId: USER_ID }),
    });
    const res = await request(makeApp(repo))
      .post('/api/v1/auth/refresh')
      .set('Origin', ORIGIN)
      .set('Cookie', `${REFRESH_COOKIE_NAME}=old-token`);

    const user = await tokens.verifyAccessToken(res.body.data.accessToken);
    expect(user.role).toBe('manager');
    expect(user.cinemaId).toBe(manager.cinemaId);
  });

  it('rejects an untrusted Origin with 403 (CSRF)', async () => {
    const repo = makeRepo();
    const res = await request(makeApp(repo))
      .post('/api/v1/auth/refresh')
      .set('Origin', 'https://evil.example')
      .set('Cookie', `${REFRESH_COOKIE_NAME}=old-token`);

    expect(res.status).toBe(403);
    expect(repo.rotateRefreshToken).not.toHaveBeenCalled();
  });

  it('rejects requests without Origin or Referer', async () => {
    const res = await request(makeApp())
      .post('/api/v1/auth/refresh')
      .set('Cookie', `${REFRESH_COOKIE_NAME}=old-token`);
    expect(res.status).toBe(403);
  });

  it('returns 401 INVALID_REFRESH_TOKEN without a cookie', async () => {
    const res = await request(makeApp()).post('/api/v1/auth/refresh').set('Origin', ORIGIN);
    expect(res.status).toBe(401);
    expect(res.body.error.code).toBe('INVALID_REFRESH_TOKEN');
  });

  it('returns 401 TOKEN_REVOKED and clears the cookie on reuse', async () => {
    const repo = makeRepo({ rotateRefreshToken: vi.fn().mockResolvedValue({ status: 'reused' }) });
    const res = await request(makeApp(repo))
      .post('/api/v1/auth/refresh')
      .set('Origin', ORIGIN)
      .set('Cookie', `${REFRESH_COOKIE_NAME}=stolen`);

    expect(res.status).toBe(401);
    expect(res.body.error.code).toBe('TOKEN_REVOKED');
    expect(refreshCookie(res)).toMatch(/Expires=Thu, 01 Jan 1970/);
  });

  it('returns 401 INVALID_REFRESH_TOKEN for an unknown or expired token', async () => {
    const repo = makeRepo({ rotateRefreshToken: vi.fn().mockResolvedValue({ status: 'invalid' }) });
    const res = await request(makeApp(repo))
      .post('/api/v1/auth/refresh')
      .set('Origin', ORIGIN)
      .set('Cookie', `${REFRESH_COOKIE_NAME}=unknown`);

    expect(res.status).toBe(401);
    expect(res.body.error.code).toBe('INVALID_REFRESH_TOKEN');
  });
});

describe('POST /api/v1/auth/logout', () => {
  it('revokes the token family and clears the cookie', async () => {
    const repo = makeRepo();
    const res = await request(makeApp(repo))
      .post('/api/v1/auth/logout')
      .set('Origin', ORIGIN)
      .set('Cookie', `${REFRESH_COOKIE_NAME}=current`);

    expect(res.status).toBe(204);
    expect(repo.revokeFamilyByTokenHash).toHaveBeenCalledWith(hashToken('current'));
    expect(refreshCookie(res)).toMatch(/Expires=Thu, 01 Jan 1970/);
  });

  it('rejects a cross-site logout with 403', async () => {
    const res = await request(makeApp())
      .post('/api/v1/auth/logout')
      .set('Referer', 'https://evil.example/form');
    expect(res.status).toBe(403);
  });
});

describe('email verification and password reset', () => {
  it('verifies an email with a valid token', async () => {
    const repo = makeRepo();
    const res = await request(makeApp(repo))
      .post('/api/v1/auth/verify-email')
      .send({ token: VALID_TOKEN });

    expect(res.status).toBe(200);
    expect(res.body.data).toEqual({ emailVerified: true });
    expect(repo.verifyEmail).toHaveBeenCalledWith(hashToken(VALID_TOKEN));
  });

  it('returns 422 INVALID_TOKEN for a used or expired token', async () => {
    const repo = makeRepo({ verifyEmail: vi.fn().mockResolvedValue(false) });
    const res = await request(makeApp(repo))
      .post('/api/v1/auth/verify-email')
      .send({ token: VALID_TOKEN });

    expect(res.status).toBe(422);
    expect(res.body.error.code).toBe('INVALID_TOKEN');
  });

  it('answers forgot-password with 202 whether or not the email exists', async () => {
    const mailer = makeMailer();
    const known = await request(makeApp(makeRepo(), mailer))
      .post('/api/v1/auth/forgot-password')
      .send({ email: account.email });
    const unknown = await request(
      makeApp(makeRepo({ findAccountByEmail: vi.fn().mockResolvedValue(null) }), mailer),
    )
      .post('/api/v1/auth/forgot-password')
      .send({ email: 'nobody@example.com' });

    expect(known.status).toBe(202);
    expect(unknown.status).toBe(202);
    expect(known.body).toEqual(unknown.body);
    expect(mailer.sendPasswordReset).toHaveBeenCalledTimes(1);
  });

  it.each(['forgot-password', 'resend-verification'])(
    'rejects invalid email input for %s before sending mail',
    async (endpoint) => {
      const mailer = makeMailer();
      await request(makeApp(makeRepo(), mailer))
        .post('/api/v1/auth/' + endpoint)
        .send({ email: '' })
        .expect(422);
      expect(mailer.sendPasswordReset).not.toHaveBeenCalled();
      expect(mailer.sendEmailVerification).not.toHaveBeenCalled();
    },
  );

  it('rejects a reset request without a new password', async () => {
    const repo = makeRepo();
    await request(makeApp(repo))
      .post('/api/v1/auth/reset-password')
      .send({ token: VALID_TOKEN })
      .expect(422);
    expect(repo.resetPassword).not.toHaveBeenCalled();
  });

  it('does not fail the request when email delivery fails', async () => {
    const mailer = makeMailer();
    vi.mocked(mailer.sendPasswordReset).mockRejectedValue(new Error('smtp down'));
    const res = await request(makeApp(makeRepo(), mailer))
      .post('/api/v1/auth/forgot-password')
      .send({ email: account.email });
    expect(res.status).toBe(202);
  });

  it('resets the password with a valid token', async () => {
    const repo = makeRepo();
    const res = await request(makeApp(repo))
      .post('/api/v1/auth/reset-password')
      .send({ token: VALID_TOKEN, newPassword: 'NewPassw0rd' });

    expect(res.status).toBe(204);
    const [hash, newHash] = vi.mocked(repo.resetPassword).mock.calls[0];
    expect(hash).toBe(hashToken(VALID_TOKEN));
    expect(await bcrypt.compare('NewPassw0rd', newHash)).toBe(true);
  });

  it('does not send verification when the repository rejects an expired registration', async () => {
    const repo = makeRepo({
      findAccountByEmail: vi.fn().mockResolvedValue({ ...account, emailVerified: false }),
      replaceOneTimeToken: vi.fn().mockResolvedValue(false),
    });
    const mailer = makeMailer();
    const res = await request(makeApp(repo, mailer))
      .post('/api/v1/auth/resend-verification')
      .send({ email: account.email });
    expect(res.status).toBe(202);
    expect(mailer.sendEmailVerification).not.toHaveBeenCalled();
  });

  it('does not send a password reset for an unverified registration', async () => {
    const repo = makeRepo({
      findAccountByEmail: vi.fn().mockResolvedValue({ ...account, emailVerified: false }),
    });
    const mailer = makeMailer();
    const res = await request(makeApp(repo, mailer))
      .post('/api/v1/auth/forgot-password')
      .send({ email: account.email });
    expect(res.status).toBe(202);
    expect(mailer.sendPasswordReset).not.toHaveBeenCalled();
  });

  it('skips resend-verification for already verified accounts', async () => {
    const mailer = makeMailer();
    const res = await request(makeApp(makeRepo(), mailer))
      .post('/api/v1/auth/resend-verification')
      .send({ email: account.email });

    expect(res.status).toBe(202);
    expect(mailer.sendEmailVerification).not.toHaveBeenCalled();
  });
});

describe('authenticated account endpoints', () => {
  it('GET /me returns the profile without secrets', async () => {
    const res = await request(makeApp())
      .get('/api/v1/auth/me')
      .set('Authorization', await bearer('customer'));

    expect(res.status).toBe(200);
    expect(res.body.data.email).toBe(account.email);
    expect(JSON.stringify(res.body)).not.toMatch(/password|hash/i);
  });

  it('GET /me requires authentication', async () => {
    const res = await request(makeApp()).get('/api/v1/auth/me');
    expect(res.status).toBe(401);
  });

  it('PATCH /me updates only the authenticated user’s supplied profile fields', async () => {
    const repo = makeRepo();
    await request(makeApp(repo))
      .patch('/api/v1/auth/me')
      .set('Authorization', await bearer('customer'))
      .send({ phoneNumber: '090123456' })
      .expect(204);

    expect(repo.updateProfile).toHaveBeenCalledWith(USER_ID, { phoneNumber: '090123456' });
  });

  it('PATCH /me rejects invalid phone numbers and fields outside the profile', async () => {
    const repo = makeRepo();
    const app = makeApp(repo);
    const authorization = await bearer('customer');
    for (const body of [
      { phoneNumber: '12345678' },
      { phoneNumber: '1234567890123456' },
      { phoneNumber: '090-1234567' },
      { fullName: 'New name', email: 'other@cinema.local' },
      {},
    ]) {
      await request(app)
        .patch('/api/v1/auth/me')
        .set('Authorization', authorization)
        .send(body)
        .expect(422);
    }
    await request(app).patch('/api/v1/auth/me').send({ fullName: 'New name' }).expect(401);
    expect(repo.updateProfile).not.toHaveBeenCalled();
  });

  it('changes the password, revokes sessions and clears the cookie', async () => {
    const repo = makeRepo();
    const res = await request(makeApp(repo))
      .post('/api/v1/auth/change-password')
      .set('Authorization', await bearer('customer'))
      .send({ currentPassword: PASSWORD, newPassword: 'NewPassw0rd' });

    expect(res.status).toBe(204);
    expect(repo.changePassword).toHaveBeenCalledWith(USER_ID, expect.any(String));
    expect(refreshCookie(res)).toMatch(/Expires=Thu, 01 Jan 1970/);
  });

  it('rejects a wrong current password with 422 INVALID_CREDENTIALS', async () => {
    const repo = makeRepo();
    const res = await request(makeApp(repo))
      .post('/api/v1/auth/change-password')
      .set('Authorization', await bearer('customer'))
      .send({ currentPassword: 'Wrong1234', newPassword: 'NewPassw0rd' });

    expect(res.status).toBe(422);
    expect(res.body.error.code).toBe('INVALID_CREDENTIALS');
    expect(repo.changePassword).not.toHaveBeenCalled();
  });
});
