import { expect, it } from 'vitest';
import express from 'express';
import pino from 'pino';
import { pinoHttp } from 'pino-http';
import request from 'supertest';
import { Writable } from 'node:stream';
import { httpLogging } from './http-logging.js';

it('records request outcome without cookies, auth headers, bodies or query secrets', async () => {
  let output = '';
  const stream = new Writable({
    write(chunk, _encoding, next) {
      output += chunk.toString();
      next();
    },
  });
  const app = express();
  app.use(pinoHttp({ ...httpLogging, logger: pino({}, stream) }));
  app.get('/failure', (_req, res) => res.status(503).json({ ok: false }));
  await request(app)
    .get('/failure?token=private-query')
    .set('Cookie', 'private-cookie')
    .set('Authorization', 'Bearer private-token');
  const entry = JSON.parse(output.trim());
  expect(entry).toMatchObject({
    level: 50,
    req: { method: 'GET', url: '/failure' },
    res: { statusCode: 503 },
  });
  expect(output).not.toMatch(/private-query|private-cookie|private-token/);
  expect(entry.responseTime).toBeTypeOf('number');
});
