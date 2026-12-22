import { readFileSync } from 'node:fs';
import request from 'supertest';
import { expect, it, vi } from 'vitest';
import YAML from 'yaml';
import { updateCoreOpenApi } from '../scripts/core-openapi.js';
import { createApp } from '../src/app.js';

vi.mock('../src/db.js', () => ({ db: {} }));
vi.mock('../src/config.js', () => ({
  config: {
    corsOrigins: ['http://localhost:5173'],
    logLevel: 'silent',
    trustProxy: 0,
    auth: { accessSecret: 'test-only-secret-at-least-32-bytes', secureCookie: false },
    mailDriver: 'mock',
    notification: { secret: 'test-only-notification-secret-at-least-32-bytes' },
  },
}));

const source = readFileSync(new URL('../openai.yaml', import.meta.url), 'utf8');
const metadata = readFileSync(new URL('../scripts/openapi-metadata.yaml', import.meta.url), 'utf8');
const spec = YAML.parse(source);

type Layer = {
  route?: { path: string; methods: Record<string, boolean> };
  handle: { stack?: Layer[] };
  matchers: ((path: string) => { path: string } | false)[];
};

function registeredOperations(layers: Layer[], prefix = ''): string[] {
  return layers.flatMap(({ route, handle, matchers }) => {
    if (route) {
      const path = route.path.replace(/:([a-zA-Z]\w*)/g, '{$1}');
      return Object.keys(route.methods).map((method) => `${method} ${prefix}${path}`);
    }
    if (!handle.stack) return [];
    const mount = matchers[0]('/api/v1/auth');
    if (!mount) throw new Error('Unexpected Core router mount');
    return registeredOperations(handle.stack, mount.path.replace(/^\/api\/v1/, ''));
  });
}

it('returns a distinct code when the request does not match a route', async () => {
  const response = await request(createApp()).get('/api/v1/no-such-route').expect(404);
  expect(response.body).toMatchObject({
    success: false,
    error: { code: 'ROUTE_NOT_FOUND' },
  });
});

it('sets separate content security policies for JSON and Swagger UI', async () => {
  const app = request(createApp());
  const health = await app.get('/health').expect(200);
  expect(health.headers['content-security-policy']).toContain("default-src 'none'");
  expect(health.headers['content-security-policy']).toContain("script-src 'none'");

  const docs = await app.get('/api-docs/').expect(200);
  const policy = docs.headers['content-security-policy'];
  expect(policy).toContain("script-src 'self';");
  expect(policy).toContain("connect-src 'self'");
  expect(policy).not.toContain('upgrade-insecure-requests');
  const script = await app.get('/api-docs/swagger-ui-init.js').expect(200);
  expect(script.text).toContain('swaggerDoc');
});

it('publishes the generated OpenAPI 3.1 contract', () => {
  expect(spec.openapi).toBe('3.1.0');
  expect(spec).toEqual(YAML.parse(updateCoreOpenApi(metadata)));
});

it('documents every mounted Express route and its required path parameters', () => {
  const paths = spec.paths as Record<
    string,
    Record<string, { parameters?: { in: string; name: string; required?: boolean }[] }>
  >;
  const documented = Object.entries(paths).flatMap(([path, operations]) =>
    Object.entries(operations).map(([method, operation]) => {
      const params = operation.parameters?.filter(({ in: location }) => location === 'path') ?? [];
      expect(params.map(({ name, required }) => ({ name, required }))).toEqual(
        [...path.matchAll(/\{(\w+)\}/g)].map(([, name]) => ({ name, required: true })),
      );
      return `${method} ${path}`;
    }),
  );
  expect(documented.sort()).toEqual(registeredOperations(createApp().router.stack).sort());
});

it('resolves all local component references', () => {
  function visit(value: unknown) {
    if (!value || typeof value !== 'object') return;
    if ('$ref' in value && typeof value.$ref === 'string' && value.$ref.startsWith('#/')) {
      const target = value.$ref
        .slice(2)
        .split('/')
        .reduce((part, key) => part?.[key], spec);
      expect(target, value.$ref).toBeDefined();
    }
    Object.values(value).forEach(visit);
  }
  visit(spec);
});

it('documents the public booking headers and unique seat constraint from Zod', () => {
  const checkout = spec.paths['/bookings'].post;
  expect(checkout.parameters).toEqual(
    expect.arrayContaining([
      expect.objectContaining({
        name: 'Idempotency-Key',
        in: 'header',
        required: true,
        schema: expect.objectContaining({ format: 'uuid' }),
      }),
      expect.objectContaining({ name: 'X-Booking-Session', in: 'header', required: true }),
    ]),
  );
  expect(checkout.requestBody.content['application/json'].schema.properties.seatIds).toMatchObject({
    minItems: 1,
    maxItems: 8,
    uniqueItems: true,
  });
  expect(spec.paths['/bookings/{bookingId}'].get.parameters).toContainEqual(
    expect.objectContaining({ name: 'X-Booking-Session', in: 'header', required: false }),
  );
});
