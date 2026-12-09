import { randomUUID } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import type { NextFunction, Request, Response } from 'express';
import cors from 'cors';
import express from 'express';
import helmet from 'helmet';
import nodemailer from 'nodemailer';
import pino from 'pino';
import { pinoHttp } from 'pino-http';
import swaggerUi from 'swagger-ui-express';
import YAML from 'yaml';
import { config } from './config.js';
import { ApiError, errorHandler } from './http/errors.js';
import { createTicketEmailRouter } from './ticket-email.js';

const here = path.dirname(fileURLToPath(import.meta.url));
const openapiSpec = YAML.parse(
  fs.readFileSync(path.resolve(here, '../openai.yaml'), 'utf8'),
) as Record<string, unknown>;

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
      logger: pino({
        name: 'notification-service',
        level: config.logLevel,
        redact: ['req.headers["x-service-key"]', 'req.headers.authorization', 'req.body'],
      }),
      genReqId: (req) => req.id ?? randomUUID(),
      autoLogging: { ignore: (req) => req.url === '/health' },
    }),
  );
  app.use(helmet({ contentSecurityPolicy: false }));
  app.use(cors({ origin: config.corsOrigin, credentials: true }));
  app.use(express.json({ limit: '1mb' }));

  app.use('/api-docs', swaggerUi.serve, swaggerUi.setup(openapiSpec));

  // Notification owns no database tables (docs/database/core.dbml note).
  app.get('/health', (_req, res) => {
    ok(res, { status: 'ok', service: 'notification-service' });
  });
  app.get('/ready', (_req, res) => {
    ok(res, { status: 'ok', service: 'notification-service' });
  });

  const transport = nodemailer.createTransport({
    host: config.smtp.host,
    port: config.smtp.port,
    connectionTimeout: 3000,
    greetingTimeout: 3000,
    socketTimeout: 5000,
    disableFileAccess: true,
    disableUrlAccess: true,
  });
  app.use('/api/v1', createTicketEmailRouter(transport, config.smtp.from, config.serviceKey));
  app.use((req: Request, _res: Response, next: NextFunction) => {
    next(new ApiError(404, 'RESOURCE_NOT_FOUND', `No route for ${req.method} ${req.path}.`));
  });
  app.use(errorHandler);

  return app;
}
