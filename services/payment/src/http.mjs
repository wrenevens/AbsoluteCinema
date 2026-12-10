import { createServer } from 'node:http';
import { randomUUID } from 'node:crypto';
import { PaymentError, secureEqual } from './security.mjs';

const limit = 16384;
async function readBody(request) {
  if (Number(request.headers['content-length']) > limit)
    throw new PaymentError(413, 'CONTENT_TOO_LARGE', 'Request is too large.');
  return new Promise((resolve, reject) => {
    let total = 0,
      discard = false;
    const chunks = [];
    request.on('data', (chunk) => {
      total += chunk.length;
      if (total > limit) {
        discard = true;
        chunks.length = 0;
        reject(new PaymentError(413, 'CONTENT_TOO_LARGE', 'Request is too large.'));
      } else if (!discard) chunks.push(chunk);
    });
    request.on('end', () => {
      if (!discard) resolve(Buffer.concat(chunks));
    });
    request.on('error', () =>
      reject(new PaymentError(400, 'INVALID_REQUEST', 'Request body could not be read.')),
    );
    request.on('aborted', () =>
      reject(new PaymentError(400, 'INVALID_REQUEST', 'Request was interrupted.')),
    );
  });
}
export function createHttpServer({ handler, ready, scheduler, workerSecret, onError = () => {} }) {
  const server = createServer(async (req, res) => {
    const requestId = randomUUID();
    res.setHeader('X-Request-ID', requestId);
    res.setHeader('Cache-Control', 'no-store');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    try {
      const path = new URL(req.url, 'http://payment.internal').pathname;
      if (path === '/ready' && req.method === 'GET') {
        await ready();
        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ success: true, data: { status: 'ready' }, meta: null }));
        return;
      }
      if (path === '/api/v1/internal/jobs/run') {
        if (
          req.method !== 'POST' ||
          !workerSecret ||
          !(await secureEqual(req.headers['x-worker-key'], workerSecret))
        )
          throw new PaymentError(401, 'UNAUTHORIZED', 'Invalid worker credentials.');
        await readBody(req);
        // Enqueue one durable processing pass and return promptly, including on cold start.
        void scheduler.tick();
        res.writeHead(202, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ success: true, data: { accepted: true }, meta: null }));
        return;
      }
      const body = ['GET', 'HEAD'].includes(req.method) ? undefined : await readBody(req);
      const request = new Request(`http://payment.internal${req.url}`, {
        method: req.method,
        headers: req.headers,
        body,
      });
      const response = await handler(request);
      res.writeHead(response.status, Object.fromEntries(response.headers));
      res.end(Buffer.from(await response.arrayBuffer()));
    } catch (error) {
      const known = error instanceof PaymentError,
        status = known ? error.status : 503;
      if (!known) onError({ requestId, code: 'REQUEST_FAILED' });
      res.writeHead(status, {
        'Content-Type': 'application/json',
        ...(status === 413 ? { Connection: 'close' } : {}),
      });
      res.end(
        JSON.stringify({
          success: false,
          error: {
            code: known ? error.code : 'SERVICE_UNAVAILABLE',
            message: known ? error.message : 'Payment service is temporarily unavailable.',
            details: null,
          },
          meta: { requestId },
        }),
      );
    }
  });
  server.requestTimeout = 15000;
  server.headersTimeout = 10000;
  return server;
}
