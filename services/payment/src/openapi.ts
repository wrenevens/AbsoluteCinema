import {
  OpenAPIRegistry,
  OpenApiGeneratorV31,
  type RouteConfig,
} from '@asteasolutions/zod-to-openapi';
import { z } from 'zod';
import { simulationCharge, simulationParams, simulationRefund } from './simulation.js';
import {
  createPaymentSchema,
  refundRequestSchema,
  paymentSchema,
  refundSchema,
  errorSchema,
  envelope,
  emptySchema,
} from './schemas.js';
export function paymentOpenApi() {
  const registry = new OpenAPIRegistry();
  registry.registerComponent('securitySchemes', 'ServiceToken', {
    type: 'http',
    scheme: 'bearer',
    bearerFormat:
      'Ed25519 JWT; iss=core-service, sub=absolute-cinema-core, aud=payment-service, TTL<=60s; required scope per operation',
  });
  registry.registerComponent('securitySchemes', 'WorkerKey', {
    type: 'apiKey',
    in: 'header',
    name: 'X-Worker-Key',
  });
  registry.registerComponent('securitySchemes', 'SimulatorKey', {
    type: 'apiKey',
    in: 'header',
    name: 'X-Service-Key',
  });
  const paymentDto = registry.register('Payment', paymentSchema);
  const refundDto = registry.register('Refund', refundSchema);
  const failureDto = registry.register('Error', errorSchema);
  const id = z.object({ id: z.uuid() });
  const key = z.object({ 'Idempotency-Key': z.uuid() });
  const errors = Object.fromEntries(
    [400, 401, 403, 404, 409, 413, 422, 429, 500, 502, 503].map((status) => [
      status,
      {
        description: (
          {
            400: 'Malformed JSON, path or idempotency key',
            401: 'Missing, expired or invalid credentials',
            403: 'Insufficient scope or forbidden origin',
            404: 'Resource unavailable',
            409: 'Idempotency or state conflict',
            413: 'Body exceeds 16 KiB',
            422: 'Invalid business input',
            429: 'Rate limit exceeded',
            500: 'Unexpected server error',
            502: 'Invalid Bank response',
            503: 'Dependency temporarily unavailable',
          } as Record<number, string>
        )[status],
        content: { 'application/json': { schema: failureDto } },
      },
    ]),
  );
  const response = (schema: z.ZodType) => ({
    description: 'Successful request',
    content: { 'application/json': { schema: envelope(schema) } },
  });
  function route(
    method: RouteConfig['method'],
    path: string,
    scope: string,
    status: number,
    schema: z.ZodType,
    body?: z.ZodType,
    headers?: z.ZodObject,
  ) {
    registry.registerPath({
      method,
      path,
      operationId: method + '_' + path.replace(/[^A-Za-z0-9]+/g, '_'),
      summary: scope + ' — ' + path,
      description: 'Service JWT scope required: ' + scope,
      security: [{ ServiceToken: [] }],
      request: {
        ...(path.includes('{id}') ? { params: id } : {}),
        ...(headers ? { headers } : {}),
        ...(body
          ? { body: { required: true, content: { 'application/json': { schema: body } } } }
          : {}),
      },
      responses: { ...errors, [status]: response(schema) },
    });
  }
  route('post', '/api/v1/payments', 'payments:create', 201, paymentDto, createPaymentSchema, key);
  route('get', '/api/v1/payments/{id}', 'payments:read', 200, paymentDto);
  for (const command of ['sync', 'cancel'])
    route(
      'post',
      '/api/v1/payments/{id}/' + command,
      'payments:write',
      200,
      paymentDto,
      emptySchema,
    );
  route(
    'post',
    '/api/v1/payments/{id}/refunds',
    'refunds:create',
    202,
    refundDto,
    refundRequestSchema,
    key,
  );
  route('get', '/api/v1/refunds/{id}', 'payments:read', 200, refundDto);
  for (const operation of [
    {
      suffix: '',
      id: 'captureSimulatedPayment',
      summary: 'Capture a payment in local simulator mode',
      body: simulationCharge,
      status: 'succeeded',
    },
    {
      suffix: '/refund',
      id: 'refundSimulatedPayment',
      summary: 'Refund a simulator capture',
      body: simulationRefund,
      status: 'refunded',
    },
  ]) {
    registry.registerPath({
      method: 'put',
      path: '/api/v1/internal/simulated-payments/{bookingId}' + operation.suffix,
      operationId: operation.id,
      summary: operation.summary,
      security: [{ SimulatorKey: [] }],
      request: {
        params: simulationParams,
        body: { required: true, content: { 'application/json': { schema: operation.body } } },
      },
      responses: { ...errors, 200: response(z.object({ status: z.literal(operation.status) })) },
    });
  }
  registry.registerPath({
    method: 'post',
    path: '/api/v1/internal/jobs/run',
    operationId: 'runWorkerPass',
    summary: 'Request one authenticated worker pass',
    security: [{ WorkerKey: [] }],
    responses: { ...errors, 202: response(z.object({ accepted: z.literal(true) })) },
  });
  registry.registerPath({
    method: 'get',
    path: '/health',
    operationId: 'getHealth',
    security: [],
    summary: 'Process health',
    responses: {
      200: response(
        z.object({
          service: z.literal('absolute-cinema-payments'),
          version: z.string(),
          runtime: z.literal('typescript-express-knex'),
        }),
      ),
    },
  });
  registry.registerPath({
    method: 'get',
    path: '/ready',
    operationId: 'getReadiness',
    security: [],
    summary: 'PostgreSQL readiness',
    responses: { 200: response(z.object({ status: z.literal('ready') })), 503: errors[503] },
  });
  return new OpenApiGeneratorV31(registry.definitions).generateDocument({
    openapi: '3.1.0',
    info: {
      title: 'AbsoluteCinema Payment Service',
      version: '1.1.0',
      description:
        'Bank-backed Payment API. Integer VND; idempotency keys are UUIDs. Durable callbacks: PaymentSucceeded, PaymentExpired, PaymentCancelled, RefundSucceeded. HMAC-SHA256 over timestamp.eventId.rawBody, X-Webhook-Signature v1=<hex>; event IDs survive retry. Delivery is paused explicitly until Core is hosted. Local simulation is a separately selected development-only adapter.',
    },
    servers: [
      { url: 'https://absolutecinema-payments.onrender.com' },
      { url: '/', description: 'Current service instance, including local development' },
    ],
  });
}
