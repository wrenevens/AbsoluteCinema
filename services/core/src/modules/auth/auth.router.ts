import cookieParser from 'cookie-parser';
import {
  Router,
  type CookieOptions,
  type NextFunction,
  type Request,
  type RequestHandler,
  type Response,
} from 'express';
import { ApiError } from '../../http/errors.js';
import { createRateLimiter, type RateLimitRule } from '../../http/rate-limit.js';
import { created, noContent, ok } from '../../http/responses.js';
import { parseOrThrow } from '../../http/validation.js';
import {
  changePasswordBodySchema,
  emailOnlyBodySchema,
  loginBodySchema,
  registerBodySchema,
  resetPasswordBodySchema,
  updateProfileBodySchema,
  verifyEmailBodySchema,
} from './auth.schemas.js';
import type { AuthService, Session } from './auth.service.js';

export const REFRESH_COOKIE_NAME = 'refreshToken';
/** The refresh cookie is only sent to the auth endpoints (conventions section 7.3). */
export const REFRESH_COOKIE_PATH = '/api/v1/auth';

type RateLimitKey =
  | 'login'
  | 'register'
  | 'refresh'
  | 'verifyEmail'
  | 'resendVerification'
  | 'forgotPassword'
  | 'resetPassword'
  | 'changePassword';

const FIFTEEN_MINUTES = 15 * 60 * 1000;

/** Per-IP limits for sensitive endpoints (docs/constraint.md section 3.1, DoS row). */
export const DEFAULT_AUTH_RATE_LIMITS: Record<RateLimitKey, RateLimitRule> = {
  // Only failed attempts count, so a shared network can still log in normally.
  login: { windowMs: FIFTEEN_MINUTES, limit: 10, skipSuccessfulRequests: true },
  register: { windowMs: 60 * 60 * 1000, limit: 10 },
  refresh: { windowMs: 60 * 1000, limit: 30 },
  verifyEmail: { windowMs: FIFTEEN_MINUTES, limit: 20 },
  resendVerification: { windowMs: FIFTEEN_MINUTES, limit: 5 },
  forgotPassword: { windowMs: FIFTEEN_MINUTES, limit: 5 },
  resetPassword: { windowMs: FIFTEEN_MINUTES, limit: 10 },
  changePassword: { windowMs: FIFTEEN_MINUTES, limit: 10 },
};

export type AuthRouterOptions = {
  authenticate: RequestHandler;
  /** Origins allowed to use the cookie endpoints (same list as CORS). */
  allowedOrigins: readonly string[];
  /** Secure flag of the refresh cookie; true outside local http development. */
  secureCookie: boolean;
  rateLimits?: Partial<Record<RateLimitKey, RateLimitRule>>;
};

function originOf(value: string | undefined): string | null {
  if (!value) return null;
  try {
    return new URL(value).origin;
  } catch {
    return null;
  }
}

/**
 * CSRF protection for cookie-authenticated endpoints (conventions section 7.5):
 * the request must come from a configured origin. Browsers always send Origin
 * on cross-site POSTs; Referer is accepted as a fallback.
 */
function requireTrustedOrigin(allowedOrigins: readonly string[]): RequestHandler {
  const allowed = new Set(allowedOrigins.map((origin) => originOf(origin)).filter(Boolean));
  return (req: Request, _res: Response, next: NextFunction): void => {
    const origin = originOf(req.header('Origin')) ?? originOf(req.header('Referer'));
    if (!origin || !allowed.has(origin)) {
      next(new ApiError(403, 'FORBIDDEN', 'Request origin is not allowed.'));
      return;
    }
    next();
  };
}

export function createAuthRouter(service: AuthService, options: AuthRouterOptions): Router {
  const router = Router();
  const limits = { ...DEFAULT_AUTH_RATE_LIMITS, ...options.rateLimits };
  const limiter = Object.fromEntries(
    Object.entries(limits).map(([key, rule]) => [key, createRateLimiter(rule)]),
  ) as Record<RateLimitKey, RequestHandler>;
  const trustedOrigin = requireTrustedOrigin(options.allowedOrigins);

  const cookieBase: CookieOptions = {
    httpOnly: true,
    secure: options.secureCookie,
    sameSite: 'strict',
    path: REFRESH_COOKIE_PATH,
  };

  function sendSession(res: Response, session: Session): void {
    res.cookie(REFRESH_COOKIE_NAME, session.refreshToken, {
      ...cookieBase,
      expires: session.refreshExpiresAt,
    });
    // The refresh token is never exposed to JavaScript.
    ok(res, {
      accessToken: session.accessToken,
      sessionId: session.sessionId,
      tokenType: session.tokenType,
      expiresIn: session.expiresIn,
    });
  }

  function clearRefreshCookie(res: Response): void {
    res.clearCookie(REFRESH_COOKIE_NAME, cookieBase);
  }

  function readRefreshCookie(req: Request): string | undefined {
    const value: unknown = req.cookies?.[REFRESH_COOKIE_NAME];
    return typeof value === 'string' && value.length > 0 ? value : undefined;
  }

  // Authentication responses must never be cached (conventions section 13.8).
  router.use((_req, res, next) => {
    res.setHeader('Cache-Control', 'no-store');
    res.setHeader('Pragma', 'no-cache');
    next();
  });
  router.use(cookieParser());

  router.post('/register', limiter.register, async (req, res, next) => {
    try {
      const body = parseOrThrow(registerBodySchema, req.body, 422, 'Invalid registration data.');
      const user = await service.register(body);
      created(res, user, '/api/v1/auth/me');
    } catch (err) {
      next(err);
    }
  });

  router.post('/login', limiter.login, async (req, res, next) => {
    try {
      const body = parseOrThrow(loginBodySchema, req.body, 422, 'Invalid login data.');
      sendSession(res, await service.login(body.email, body.password));
    } catch (err) {
      next(err);
    }
  });

  router.post('/refresh', trustedOrigin, limiter.refresh, async (req, res, next) => {
    try {
      sendSession(res, await service.refresh(readRefreshCookie(req)));
    } catch (err) {
      clearRefreshCookie(res);
      next(err);
    }
  });

  router.post('/logout', trustedOrigin, async (req, res, next) => {
    try {
      await service.logout(readRefreshCookie(req));
      clearRefreshCookie(res);
      noContent(res);
    } catch (err) {
      next(err);
    }
  });

  router.post('/verify-email', limiter.verifyEmail, async (req, res, next) => {
    try {
      const body = parseOrThrow(verifyEmailBodySchema, req.body, 422, 'Invalid verification data.');
      await service.verifyEmail(body.token);
      ok(res, { emailVerified: true });
    } catch (err) {
      next(err);
    }
  });

  router.post('/resend-verification', limiter.resendVerification, async (req, res, next) => {
    try {
      const body = parseOrThrow(emailOnlyBodySchema, req.body, 422, 'Invalid email.');
      await service.resendVerification(body.email);
      ok(res, null, null, 202);
    } catch (err) {
      next(err);
    }
  });

  router.post('/forgot-password', limiter.forgotPassword, async (req, res, next) => {
    try {
      const body = parseOrThrow(emailOnlyBodySchema, req.body, 422, 'Invalid email.');
      await service.forgotPassword(body.email);
      ok(res, null, null, 202);
    } catch (err) {
      next(err);
    }
  });

  router.post('/reset-password', limiter.resetPassword, async (req, res, next) => {
    try {
      const body = parseOrThrow(resetPasswordBodySchema, req.body, 422, 'Invalid reset data.');
      await service.resetPassword(body.token, body.newPassword);
      clearRefreshCookie(res);
      noContent(res);
    } catch (err) {
      next(err);
    }
  });

  router.post(
    '/change-password',
    limiter.changePassword,
    options.authenticate,
    async (req, res, next) => {
      try {
        const body = parseOrThrow(
          changePasswordBodySchema,
          req.body,
          422,
          'Invalid password data.',
        );
        await service.changePassword(req.user!.id, body.currentPassword, body.newPassword);
        // Every session, including this one, is revoked: the client must log in again.
        clearRefreshCookie(res);
        noContent(res);
      } catch (err) {
        next(err);
      }
    },
  );

  router.get('/me', options.authenticate, async (req, res, next) => {
    try {
      ok(res, await service.me(req.user!.id));
    } catch (err) {
      next(err);
    }
  });

  router.patch('/me', options.authenticate, async (req, res, next) => {
    try {
      const changes = parseOrThrow(updateProfileBodySchema, req.body, 422);
      await service.updateProfile(req.user!.id, changes);
      noContent(res);
    } catch (err) {
      next(err);
    }
  });

  return router;
}
