import { randomUUID } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import type { NextFunction, Request, Response } from 'express';
import cors from 'cors';
import express from 'express';
import helmet from 'helmet';
import pino from 'pino';
import { pinoHttp } from 'pino-http';
import {
  apiContentSecurityPolicy,
  swaggerContentSecurityPolicy,
} from '../../shared/content-security-policy.js';
import { httpLogging } from '../../shared/http-logging.js';
import swaggerUi from 'swagger-ui-express';
import YAML from 'yaml';
import { config } from './config.js';
import { db } from './db.js';
import { ApiError, errorHandler } from './http/errors.js';
import { createRateLimiter } from './http/rate-limit.js';
import { ok } from './http/responses.js';
import { createAuthenticate } from './middleware/auth.js';
import { createAuthRepository } from './modules/auth/auth.repository.js';
import { createAuthRouter } from './modules/auth/auth.router.js';
import { createAuthService } from './modules/auth/auth.service.js';
import { createTokenService } from './modules/auth/token.service.js';
import { createAuditoriumRepository } from './modules/auditoriums/auditorium.repository.js';
import { createAuditoriumsRouter } from './modules/auditoriums/auditorium.router.js';
import { createBookingsRouter } from './modules/bookings/booking.router.js';
import { createBookingOperationsRouter } from './modules/bookings/booking-operations.router.js';
import { createBookingService } from './modules/bookings/booking.service.js';
import type { PaymentCoordinator } from './modules/bookings/payment-coordinator.js';
import { createPaymentWebhook } from './modules/bookings/payment-webhook.js';
import { createBookingPolicyRouter } from './modules/bookings/policy.js';
import { createChatRouter } from './modules/chat/chat.router.js';
import { createCinemaRepository } from './modules/cinemas/cinema.repository.js';
import { createCinemasRouter } from './modules/cinemas/cinema.router.js';
import { createComboRepository } from './modules/combos/combo.repository.js';
import { createCombosRouter } from './modules/combos/combo.router.js';
import { createGenreRepository } from './modules/genres/genre.repository.js';
import { createGenresRouter } from './modules/genres/genre.router.js';
import { createMovieRepository } from './modules/movies/movie.repository.js';
import { createMoviesRouter } from './modules/movies/movie.router.js';
import { createAnalyticsRouter } from './modules/reports/analytics.router.js';
import { createSeatPriceRepository } from './modules/seat-prices/seat-price.repository.js';
import { createSeatPricesRouter } from './modules/seat-prices/seat-price.router.js';
import { createSeatRepository } from './modules/seats/seat.repository.js';
import { createSeatsRouter } from './modules/seats/seat.router.js';
import { createShowtimeOperations } from './modules/showtimes/showtime.operations.js';
import { createShowtimeOperationsRouter } from './modules/showtimes/showtime.operations.router.js';
import { createShowtimeRepository } from './modules/showtimes/showtime.repository.js';
import { createShowtimesRouter } from './modules/showtimes/showtime.router.js';
import { createCheckInRouter } from './modules/tickets/check-in.router.js';
import { createUserRepository } from './modules/users/user.repository.js';
import { createUsersRouter } from './modules/users/user.router.js';

const here = path.dirname(fileURLToPath(import.meta.url));
const openapiSpec = YAML.parse(
  fs.readFileSync(path.resolve(here, '../openai.yaml'), 'utf8'),
) as Record<string, unknown>;

export function createApp(bankPayments?: PaymentCoordinator): express.Express {
  const app = express();
  app.disable('x-powered-by');
  app.set('trust proxy', config.trustProxy);

  const logger = pino({
    name: 'core-service',
    level: config.logLevel,
    // Never log credentials (docs/constraint.md section 3.1).
    redact: {
      paths: [
        'req.headers.authorization',
        'req.headers["x-booking-session"]',
        'req.headers.cookie',
        'res.headers["set-cookie"]',
        'req.body.password',
        'req.body.currentPassword',
        'req.body.newPassword',
        'req.body.token',
        'req.body.message',
        'req.body.history',
        'req.body.qrToken',
        'req.body.code',
        'req.body.contactEmail',
        'req.body.contactPhone',
      ],
      censor: '[REDACTED]',
    },
  });
  const tokens = createTokenService({
    secret: config.auth.accessSecret,
    issuer: config.auth.issuer,
    audience: config.auth.audience,
    accessTtlSeconds: config.auth.accessTtlSeconds,
  });
  const authRepo = createAuthRepository(db, config.notification.secret);
  const authenticate = createAuthenticate(async (token) => {
    const claims = await tokens.verifyAccessToken(token);
    if (claims.role === 'customer') return claims;

    const account = await authRepo.findAccountById(claims.id);
    if (!account || account.locked || !account.emailVerified) {
      throw new ApiError(401, 'UNAUTHORIZED', 'Account is unavailable.');
    }
    if (claims.role !== account.role) {
      throw new ApiError(403, 'FORBIDDEN', 'Your role has changed. Sign in again.');
    }
    return { ...claims, cinemaId: account.cinemaId };
  });

  const authService = createAuthService({
    repo: authRepo,
    tokens,
    queueEmails: true,
    appBaseUrl: config.auth.appBaseUrl,
    refreshTtlSeconds: config.auth.refreshTtlSeconds,
    onMailError: (err, kind) => {
      logger.warn({ err: (err as Error)?.message, kind }, 'auth email delivery failed');
    },
  });

  app.use((req: Request, res: Response, next: NextFunction) => {
    const requestId = req.header('X-Request-ID') || randomUUID();
    req.id = requestId;
    res.locals.requestId = requestId;
    res.setHeader('X-Request-ID', requestId);
    next();
  });

  app.use(
    pinoHttp<Request, Response>({
      ...httpLogging,
      logger,
      genReqId: (req) => req.id ?? randomUUID(),
      autoLogging: { ignore: (req) => req.url === '/health' },
    }),
  );
  app.use(helmet({ contentSecurityPolicy: apiContentSecurityPolicy }));
  app.use(cors({ origin: config.corsOrigins, credentials: true }));
  // Global per-IP limit; sensitive auth routes add stricter limits of their own.
  app.use(createRateLimiter({ windowMs: 60 * 1000, limit: 300 }));
  app.use('/api/v1', createPaymentWebhook(db, config.payment?.bank?.webhookSecret));
  app.use(express.json({ limit: '1mb' }));

  app.use(
    '/api-docs',
    helmet.contentSecurityPolicy(swaggerContentSecurityPolicy),
    swaggerUi.serve,
    swaggerUi.setup(openapiSpec, { swaggerOptions: { validatorUrl: null } }),
  );

  app.get('/health', (_req, res) => {
    ok(res, { status: 'ok', service: 'core-service' });
  });

  app.get('/ready', async (_req, res, next) => {
    try {
      await db.raw('select 1');
      ok(res, { status: 'ok', service: 'core-service' });
    } catch {
      next(new ApiError(503, 'SERVICE_UNAVAILABLE', 'Database is not ready.'));
    }
  });

  app.use(
    '/api/v1/auth',
    createAuthRouter(authService, {
      authenticate,
      allowedOrigins: config.corsOrigins,
      secureCookie: config.auth.secureCookie,
    }),
  );
  app.use('/api/v1', createChatRouter(db, authRepo, authenticate, config.chat));
  const bookings = createBookingService(db, undefined, bankPayments);
  app.use('/api/v1', createBookingsRouter(bookings, authenticate));
  app.use('/api/v1', createBookingOperationsRouter(db, authenticate, bookings));
  app.use('/api/v1', createAnalyticsRouter(db, authenticate));
  app.use('/api/v1', createBookingPolicyRouter(db, authenticate));
  app.use('/api/v1', createCombosRouter(createComboRepository(db), authenticate));
  app.use('/api/v1', createShowtimesRouter(createShowtimeRepository(db), authenticate));
  app.use('/api/v1', createShowtimeOperationsRouter(createShowtimeOperations(db), authenticate));
  app.use('/api/v1', createCheckInRouter(db, authenticate));
  app.use('/api/v1', createUsersRouter(createUserRepository(db), authenticate));
  app.use('/api/v1', createGenresRouter(createGenreRepository(db), authenticate));
  app.use('/api/v1', createMoviesRouter(createMovieRepository(db), authenticate));
  app.use('/api/v1', createCinemasRouter(createCinemaRepository(db), authenticate));
  app.use('/api/v1', createAuditoriumsRouter(createAuditoriumRepository(db), authenticate));
  app.use('/api/v1', createSeatsRouter(createSeatRepository(db), authenticate));
  app.use('/api/v1', createSeatPricesRouter(createSeatPriceRepository(db), authenticate));

  app.use((req: Request, _res: Response, next: NextFunction) => {
    next(new ApiError(404, 'ROUTE_NOT_FOUND', `No route for ${req.method} ${req.path}.`));
  });
  app.use(errorHandler);

  return app;
}
