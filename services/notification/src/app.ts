import { randomUUID } from 'node:crypto';
import type { NextFunction, Request, Response } from 'express';
import cors from 'cors';
import express from 'express';
import helmet from 'helmet';
import pino from 'pino';
import { pinoHttp } from 'pino-http';
import { config } from './config.js';
import { ApiError, errorHandler } from './http/errors.js';

const ok = (res: Response, data: unknown): void => {
  res.status(200).json({ success: true, data, meta: null });
};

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
      logger: pino({ name: 'notification-service', level: config.logLevel }),
      genReqId: (req) => req.id ?? randomUUID(),
      autoLogging: { ignore: (req) => req.url === '/health' },
    }),
  );
  app.use(helmet());
  app.use(cors({ origin: config.corsOrigin, credentials: true }));
  app.use(express.json({ limit: '1mb' }));

  // Notification owns no database tables (docs/database/core.dbml note).
  app.get('/health', (_req, res) => {
    ok(res, { status: 'ok', service: 'notification-service' });
  });
  app.get('/ready', (_req, res) => {
    ok(res, { status: 'ok', service: 'notification-service' });
  });

  // Notification endpoints will be added here once docs/api/notification-api.md is frozen.
  app.use((req: Request, _res: Response, next: NextFunction) => {
    next(new ApiError(404, 'RESOURCE_NOT_FOUND', `No route for ${req.method} ${req.path}.`));
  });
  app.use(errorHandler);

  return app;
}
