import { readFile, writeFile } from 'node:fs/promises';
import { OpenAPIRegistry, OpenApiGeneratorV31 } from '@asteasolutions/zod-to-openapi';
import { z } from 'zod';
import YAML from 'yaml';
import { format } from 'prettier';
import { notificationSchema } from '../../shared/notification.schemas.js';
import { ticketSchema } from '../src/ticket-email.js';

const registry = new OpenAPIRegistry();
registry.registerComponent('securitySchemes', 'ServiceKey', {
  type: 'apiKey',
  in: 'header',
  name: 'X-Service-Key',
});
const response = (schema: z.ZodType) => ({
  description: 'Response',
  content: { 'application/json': { schema } },
});
const error = z.object({
  success: z.literal(false),
  error: z.object({ code: z.string(), message: z.string(), details: z.unknown().nullable() }),
  meta: z.object({ requestId: z.string().nullable() }),
});
registry.registerPath({
  method: 'post',
  path: '/api/v1/notifications/email',
  operationId: 'sendTransactionalEmail',
  summary: 'Send a typed transactional email',
  security: [{ ServiceKey: [] }],
  request: {
    body: {
      required: true,
      content: { 'application/json': { schema: notificationSchema.or(ticketSchema) } },
    },
  },
  responses: {
    200: response(
      z.object({
        success: z.literal(true),
        data: z.object({ eventId: z.uuid(), status: z.enum(['accepted', 'sent']) }),
        meta: z.null(),
      }),
    ),
    ...Object.fromEntries(
      [400, 401, 410, 413, 422, 429, 503].map((code) => [code, response(error)]),
    ),
  },
});
for (const path of ['/health', '/ready'])
  registry.registerPath({
    method: 'get',
    path,
    operationId: path === '/health' ? 'getHealth' : 'getReadiness',
    summary: 'Process readiness',
    security: [],
    responses: {
      200: response(
        z.object({
          success: z.literal(true),
          data: z.object({
            status: z.literal('ok'),
            service: z.literal('notification-service'),
            deliveryConfigured: z.boolean(),
          }),
          meta: z.null(),
        }),
      ),
    },
  });
const spec = new OpenApiGeneratorV31(registry.definitions).generateDocument({
  openapi: '3.1.0',
  info: {
    title: 'AbsoluteCinema Notification Service',
    version: '1.0.0',
    description:
      'Authenticated server-to-server transactional email. Acceptance means provider acceptance, not inbox delivery. Core owns the durable outbox and retries. Types include account verification/reset, payment requests and expiry, tickets, cancellation and refund progress. The legacy ticket-only body is retained for rolling upgrades.',
  },
  servers: [{ url: '/' }],
});
const file = new URL('../openai.yaml', import.meta.url);
if (process.argv.includes('--check')) {
  if (JSON.stringify(YAML.parse(await readFile(file, 'utf8'))) !== JSON.stringify(spec))
    throw Error('Notification OpenAPI is stale');
  console.log('Notification OpenAPI matches runtime Zod schemas.');
} else
  await writeFile(
    file,
    await format(YAML.stringify(spec), { parser: 'yaml', printWidth: 100, singleQuote: true }),
  );
