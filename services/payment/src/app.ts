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
import { createSimulationRouter } from './simulation.js';
import { ApiError, errorHandler } from './http/errors.js';

const here = path.dirname(fileURLToPath(import.meta.url));
const openapiSpec = YAML.parse(
  fs.readFileSync(path.resolve(here, '../openai.yaml'), 'utf8'),
) as Record<string, unknown>;

const ok = (res: Response, data: unknown, status = 200): void => {
  res.status(status).json({ success: true, data, meta: null });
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
      logger: pino({
        name: 'payment-service',
        level: config.logLevel,
        redact: ['req.headers["x-service-key"]'],
      }),
      genReqId: (req) => req.id ?? randomUUID(),
      autoLogging: { ignore: (req) => req.url === '/health' },
    }),
  );
  app.use(helmet({ contentSecurityPolicy: false }));
  app.use(cors({ origin: config.corsOrigin, credentials: true }));
  app.use(express.json({ limit: '1mb' }));

  app.use('/api-docs', swaggerUi.serve, swaggerUi.setup(openapiSpec));

  app.get('/health', (_req, res) => {
    ok(res, { status: 'ok', service: 'payment-service' });
  });
  app.get('/ready', async (_req, res, next) => {
    try {
      await db.raw('select 1');
      ok(res, { status: 'ok', service: 'payment-service' });
    } catch {
      next(new ApiError(503, 'SERVICE_UNAVAILABLE', 'Database is not ready.'));
    }
  });

  app.use('/api/v1', createSimulationRouter(db, config.serviceKey));
  app.use((req: Request, _res: Response, next: NextFunction) => {
    next(new ApiError(404, 'RESOURCE_NOT_FOUND', `No route for ${req.method} ${req.path}.`));
  });
  app.use(errorHandler);

  return app;
}
