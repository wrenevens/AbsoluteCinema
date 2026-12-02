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
import swaggerUi from 'swagger-ui-express';
import YAML from 'yaml';
import { config } from './config.js';
import { db } from './db.js';
import { ApiError, errorHandler } from './http/errors.js';
import { ok } from './http/responses.js';
import { createAuditoriumRepository } from './modules/auditoriums/auditorium.repository.js';
import { createAuditoriumsRouter } from './modules/auditoriums/auditorium.router.js';
import { createCinemaRepository } from './modules/cinemas/cinema.repository.js';
import { createCinemasRouter } from './modules/cinemas/cinema.router.js';
import { createGenreRepository } from './modules/genres/genre.repository.js';
import { createGenresRouter } from './modules/genres/genre.router.js';
import { createMovieRepository } from './modules/movies/movie.repository.js';
import { createMoviesRouter } from './modules/movies/movie.router.js';
import { createSeatPriceRepository } from './modules/seat-prices/seat-price.repository.js';
import { createSeatPricesRouter } from './modules/seat-prices/seat-price.router.js';
import { createSeatRepository } from './modules/seats/seat.repository.js';
import { createSeatsRouter } from './modules/seats/seat.router.js';

const here = path.dirname(fileURLToPath(import.meta.url));
const openapiSpec = YAML.parse(
  fs.readFileSync(path.resolve(here, '../openai.yaml'), 'utf8'),
) as Record<string, unknown>;

export function createApp(): express.Express {
  const app = express();
  app.disable('x-powered-by');

  app.use((req: Request, res: Response, next: NextFunction) => {
    const requestId = req.header('X-Request-ID') || randomUUID();
    req.id = requestId;
    res.locals.requestId = requestId;
    res.setHeader('X-Request-ID', requestId);
    next();
  });

  app.use(
    pinoHttp<Request, Response>({
      logger: pino({ name: 'core-service', level: config.logLevel }),
      genReqId: (req) => req.id ?? randomUUID(),
      autoLogging: { ignore: (req) => req.url === '/health' },
    }),
  );
  app.use(helmet({ contentSecurityPolicy: false }));
  app.use(cors({ origin: config.corsOrigin, credentials: true }));
  app.use(express.json({ limit: '1mb' }));

  app.use('/api-docs', swaggerUi.serve, swaggerUi.setup(openapiSpec));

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

  app.use('/api/v1', createGenresRouter(createGenreRepository(db)));
  app.use('/api/v1', createMoviesRouter(createMovieRepository(db)));
  app.use('/api/v1', createCinemasRouter(createCinemaRepository(db)));
  app.use('/api/v1', createAuditoriumsRouter(createAuditoriumRepository(db)));
  app.use('/api/v1', createSeatsRouter(createSeatRepository(db)));
  app.use('/api/v1', createSeatPricesRouter(createSeatPriceRepository(db)));

  app.use((req: Request, _res: Response, next: NextFunction) => {
    next(new ApiError(404, 'RESOURCE_NOT_FOUND', `No route for ${req.method} ${req.path}.`));
  });
  app.use(errorHandler);

  return app;
}
