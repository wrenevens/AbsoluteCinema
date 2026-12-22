import { randomUUID } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import type { NextFunction, Request, Response } from 'express';
import cors from 'cors';
import express from 'express';
import helmet from 'helmet';
import { rateLimit } from 'express-rate-limit';
import { createEmailSender } from './provider.js';
import { createEmailRouter } from './email.router.js';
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
import { ApiError, errorHandler } from './http/errors.js';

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
  app.set('trust proxy', config.trustProxy);

  app.use((req: Request, res: Response, next: NextFunction) => {
    const validId = (v: string | undefined) =>
      v && /^[A-Za-z0-9_.:-]{1,128}$/.test(v) ? v : undefined;
    const requestId = validId(req.header('X-Request-ID')) || randomUUID();
    res.locals.correlationId = validId(req.header('X-Correlation-ID')) || requestId;
    res.setHeader('X-Correlation-ID', res.locals.correlationId);
    req.id = requestId;
    res.locals.requestId = requestId;
    res.setHeader('X-Request-ID', requestId);
    next();
  });
  app.use(
    pinoHttp<Request, Response>({
      ...httpLogging,
      logger: pino({
        name: 'notification-service',
        level: config.logLevel,
        redact: ['req.headers["x-service-key"]', 'req.headers.authorization', 'req.body'],
      }),
      genReqId: (req) => req.id ?? randomUUID(),
      customProps: (_req, res) => ({ correlationId: res.locals.correlationId }),
      autoLogging: { ignore: (req) => req.url === '/health' },
    }),
  );
  app.use(helmet({ contentSecurityPolicy: apiContentSecurityPolicy }));
  app.use(cors({ origin: config.corsOrigin, credentials: true }));
  app.use(
    rateLimit({
      windowMs: 60000,
      limit: 300,
      standardHeaders: 'draft-8',
      legacyHeaders: false,
      handler: (_req, _res, next) => next(new ApiError(429, 'RATE_LIMITED', 'Too many requests.')),
    }),
  );
  app.use(express.json({ limit: '32kb' }));

  app.get('/api-docs/openapi.json', (_req, res) => res.json(openapiSpec));
  app.use(
    '/api-docs',
    helmet.contentSecurityPolicy(swaggerContentSecurityPolicy),
    swaggerUi.serve,
    swaggerUi.setup(openapiSpec, { swaggerOptions: { validatorUrl: null } }),
  );

  // Notification owns no database tables (docs/database/core.dbml note).
  app.get('/health', (_req, res) => {
    ok(res, {
      status: 'ok',
      service: 'notification-service',
      deliveryConfigured: config.provider !== 'disabled',
    });
  });
  app.get('/ready', (_req, res) => {
    ok(res, {
      status: 'ok',
      service: 'notification-service',
      deliveryConfigured: config.provider !== 'disabled',
    });
  });

  const transport = createEmailSender(config);
  app.use(
    '/api/v1',
    createEmailRouter(transport, {
      from: config.smtp.from,
      key: config.serviceKey,
      linkOrigins: config.linkOrigins,
      paymentOrigins: config.paymentOrigins,
      deliveryConfigured: config.provider !== 'disabled',
    }),
  );
  app.use((req: Request, _res: Response, next: NextFunction) => {
    next(new ApiError(404, 'ROUTE_NOT_FOUND', `No route for ${req.method} ${req.path}.`));
  });
  app.use(errorHandler);

  return app;
}
