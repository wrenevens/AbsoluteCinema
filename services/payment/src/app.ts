import { randomUUID } from 'node:crypto';
import { readFileSync } from 'node:fs';
import express, { type Request, type Response } from 'express';
import cors from 'cors';
import helmet from 'helmet';
import { rateLimit } from 'express-rate-limit';
import pino, { type Logger } from 'pino';
import { pinoHttp } from 'pino-http';
import swaggerUi from 'swagger-ui-express';
import YAML from 'yaml';
import type { Knex } from 'knex';
import { createPaymentRouter, type PaymentRoutes } from './api.js';
import { errorHandler, PaymentError } from './errors.js';
import { secureEqual } from './security.js';
import { emptySchema } from './schemas.js';
import { requestContext } from './context.js';
import { createSimulationRouter } from './simulation.js';
export interface AppOptions {
  routes?: PaymentRoutes;
  ready: () => Promise<unknown>;
  scheduler?: { tick(): Promise<unknown> };
  workerSecret?: string;
  logger?: Logger;
  corsOrigins?: string[];
  rateLimitMax?: number;
  rateLimitWindowMs?: number;
  simulation?: { db: Knex; serviceKey?: string; refundOnly?: boolean };
}
export function createApp(options: AppOptions): express.Express {
  const app = express();
  app.disable('x-powered-by');
  // Render terminates TLS and supplies one trusted forwarding hop.
  app.set('trust proxy', 1);
  app.use((req, res, next) => {
    const valid = (value: string | undefined) =>
      value && /^[A-Za-z0-9._:-]{1,128}$/.test(value) ? value : randomUUID();
    const requestId = valid(req.header('X-Request-ID')),
      correlationId = req.header('X-Correlation-ID')
        ? valid(req.header('X-Correlation-ID'))
        : requestId;
    req.id = requestId;
    res.locals.requestId = requestId;
    res.locals.correlationId = correlationId;
    res.setHeader('X-Request-ID', requestId);
    res.setHeader('X-Correlation-ID', correlationId);
    res.setHeader('Cache-Control', 'no-store');
    requestContext.run({ requestId, correlationId }, next);
  });
  app.use(
    pinoHttp<Request, Response>({
      logger: options.logger ?? pino({ name: 'payment-service' }),
      genReqId: (req) => req.id,
      customProps: (_req, res) => ({ correlationId: res.locals.correlationId }),
      serializers: {
        req: (req) => ({ id: req.id, method: req.method, url: req.url }),
        res: (res) => ({ statusCode: res.statusCode }),
      },
      autoLogging: { ignore: (req) => req.url === '/health' || req.url === '/ready' },
    }),
  );
  app.use(helmet());
  const origins = options.corsOrigins ?? [];
  app.use(
    cors({
      origin(origin, callback) {
        if (!origin || origins.includes(origin)) callback(null, true);
        else callback(new PaymentError(403, 'FORBIDDEN', 'Origin is not allowed.'));
      },
      credentials: false,
      methods: ['GET', 'POST', 'OPTIONS'],
      allowedHeaders: [
        'Authorization',
        'Content-Type',
        'Idempotency-Key',
        'X-Request-ID',
        'X-Correlation-ID',
        'X-Worker-Key',
      ],
    }),
  );
  const spec = YAML.parse(
    readFileSync(new URL('../openai.yaml', import.meta.url), 'utf8'),
  ) as Record<string, unknown>;
  app.get('/api-docs/openapi.json', (_req, res) => {
    res.json(spec);
  });
  app.use(
    '/api-docs',
    helmet({ contentSecurityPolicy: false }),
    swaggerUi.serve,
    swaggerUi.setup(spec),
  );
  app.get('/health', (_req, res) => {
    res.json({
      success: true,
      data: {
        service: 'absolute-cinema-payments',
        version: '1.1.0',
        runtime: 'typescript-express-knex',
      },
      meta: null,
    });
  });
  app.get('/ready', async (_req, res) => {
    try {
      await options.ready();
    } catch {
      throw new PaymentError(503, 'SERVICE_UNAVAILABLE', 'Database is not ready.');
    }
    res.json({ success: true, data: { status: 'ready' }, meta: null });
  });
  app.use(
    rateLimit({
      windowMs: options.rateLimitWindowMs ?? 60000,
      limit: options.rateLimitMax ?? 300,
      standardHeaders: 'draft-8',
      legacyHeaders: false,
      handler: (_req, _res, next) =>
        next(new PaymentError(429, 'RATE_LIMITED', 'Too many requests.')),
    }),
  );
  app.use(express.json({ limit: '16kb', strict: true }));
  app.post('/api/v1/internal/jobs/run', async (req, res) => {
    if (
      !options.workerSecret ||
      !options.scheduler ||
      !(await secureEqual(req.header('X-Worker-Key'), options.workerSecret))
    )
      throw new PaymentError(401, 'UNAUTHORIZED', 'Invalid worker credentials.');
    emptySchema.parse(req.body ?? {});
    void options.scheduler.tick();
    res.status(202).json({ success: true, data: { accepted: true }, meta: null });
  });
  if (options.simulation)
    app.use(
      '/api/v1',
      createSimulationRouter(
        options.simulation.db,
        options.simulation.serviceKey,
        options.simulation.refundOnly,
      ),
    );
  if (options.routes) app.use('/api/v1', createPaymentRouter(options.routes));
  app.use((_req, _res, next) =>
    next(new PaymentError(404, 'RESOURCE_NOT_FOUND', 'Endpoint is unavailable.')),
  );
  app.use(errorHandler);
  return app;
}
