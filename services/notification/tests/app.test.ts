import request from 'supertest';
import { randomUUID } from 'node:crypto';
import { expect, it, vi } from 'vitest';
import { createApp } from '../src/app.js';
vi.mock('../src/config.js', () => ({
  config: {
    env: 'test',
    logLevel: 'silent',
    trustProxy: 0,
    provider: 'smtp',
    corsOrigin: 'http://localhost:5173',
    serviceKey: 'test-key',
    smtp: { from: 'sender@example.test' },
    linkOrigins: ['http://localhost:5173'],
    paymentOrigins: ['https://ap-bank.vercel.app'],
  },
}));
vi.mock('../src/provider.js', () => ({
  createEmailSender: () => ({ sendMail: async () => ({ accepted: ['customer@example.test'] }) }),
}));
const api = () => request(createApp());
it('exposes health and readiness without sending an email', async () => {
  for (const path of ['/health', '/ready']) {
    const r = await api().get(path).expect(200);
    expect(r.body.data.deliveryConfigured).toBe(true);
  }
});
it('serves generated OpenAPI and Swagger', async () => {
  const r = await api().get('/api-docs/openapi.json').expect(200);
  expect(r.body.paths['/api/v1/notifications/email'].post).toBeTruthy();
  await api().get('/api-docs/').expect(200);
});
it('returns standard errors for missing routes and malformed JSON', async () => {
  const r = await api().get('/missing').expect(404);
  expect(r.body.error.code).toBe('RESOURCE_NOT_FOUND');
  await api()
    .post('/api/v1/notifications/email')
    .set('Content-Type', 'application/json')
    .send('{')
    .expect(400);
});
it('limits bodies before provider access', async () => {
  await api()
    .post('/api/v1/notifications/email')
    .send({ data: 'x'.repeat(40000) })
    .expect(413);
});
it('rejects unauthorized email requests', async () => {
  await api().post('/api/v1/notifications/email').send({}).expect(401);
});
it('propagates request IDs and applies security headers', async () => {
  const r = await api()
    .get('/missing')
    .set('X-Request-ID', 'flow-1')
    .set('X-Correlation-ID', 'trace-1')
    .expect(404);
  expect(r.headers['x-request-id']).toBe('flow-1');
  expect(r.headers['x-correlation-id']).toBe('trace-1');
  expect(r.headers['content-security-policy']).toBeTruthy();
  expect(r.headers['x-content-type-options']).toBe('nosniff');
});
it('replaces invalid request identifiers and exposes only configured CORS origin', async () => {
  const r = await api()
    .get('/health')
    .set('X-Request-ID', 'invalid id')
    .set('Origin', 'https://untrusted.test')
    .expect(200);
  expect(r.headers['x-request-id']).not.toBe('invalid id');
  expect(r.headers['access-control-allow-origin']).toBe('http://localhost:5173');
});
it('accepts a valid typed auth email through the assembled app', async () => {
  const eventId = randomUUID();
  const r = await api()
    .post('/api/v1/notifications/email')
    .set('X-Service-Key', 'test-key')
    .send({
      eventId,
      type: 'email_verification',
      to: 'customer@example.test',
      expiresAt: '2041-01-01T00:15:00Z',
      data: { link: 'http://localhost:5173/verify-email?token=sample' },
    })
    .expect(200);
  expect(r.body.data).toEqual({ eventId, status: 'accepted' });
});
