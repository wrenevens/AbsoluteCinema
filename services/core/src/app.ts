import { randomUUID } from 'node:crypto';
import type { NextFunction, Request, Response } from 'express';
import cors from 'cors';
import express from 'express';
import helmet from 'helmet';
import pino from 'pino';
import { pinoHttp } from 'pino-http';
import { config } from './config.js';
import { db } from './db.js';
import { ApiError, errorHandler } from './http/errors.js';
import { ok } from './http/responses.js';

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
  app.use(helmet());
  app.use(cors({ origin: config.corsOrigin, credentials: true }));
  app.use(express.json({ limit: '1mb' }));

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

  // Route modules for the frozen CRUD resources are added here by service owners.
  // app.use('/api/v1', router);

  app.use((req: Request, _res: Response, next: NextFunction) => {
    next(new ApiError(404, 'RESOURCE_NOT_FOUND', `No route for ${req.method} ${req.path}.`));
  });
  app.use(errorHandler);

  return app;
}
