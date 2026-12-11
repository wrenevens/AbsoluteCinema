import {
  PaymentError,
  uuid,
  verifyServiceToken,
  validateCreate,
  secureEqual,
} from './security.mjs';

export function createHandler({ store, bank, worker, jwks, workerSecret, mode = 'api' }) {
  return async (request) => {
    const requestId = crypto.randomUUID();
    const json = (data, status = 200) =>
      new Response(JSON.stringify({ success: true, data, meta: null }), {
        status,
        headers: {
          'Content-Type': 'application/json',
          'Cache-Control': 'no-store',
          'X-Request-ID': requestId,
        },
      });
    try {
      const path = new URL(request.url).pathname
        .replace(/^.*\/api\/v1/, '')
        .replace(/^\/functions\/v1\/payments-api/, '');
      if (mode === 'worker') {
        if (
          request.method !== 'POST' ||
          !workerSecret ||
          workerSecret.length < 32 ||
          !(await secureEqual(request.headers.get('X-Worker-Key'), workerSecret))
        )
          throw new PaymentError(401, 'UNAUTHORIZED', 'Invalid worker credentials.');
        return json(await worker.run());
      }
      if (request.method === 'GET' && path === '/health')
        return json({ service: 'absolute-cinema-payments', version: '1.0.0' });
      const refundRoute = /^\/refunds\/([0-9a-f-]+)$/i.exec(path);
      const paymentRoute = /^\/payments\/([0-9a-f-]+)(?:\/(sync|cancel|refunds))?$/i.exec(path);
      let command, scope, id;
      if (path === '/payments' && request.method === 'POST') {
        command = 'create';
        scope = 'payments:create';
      } else if (refundRoute && request.method === 'GET') {
        command = 'refund_status';
        scope = 'payments:read';
        id = refundRoute[1];
      } else if (paymentRoute && request.method === 'GET' && !paymentRoute[2]) {
        command = 'get';
        scope = 'payments:read';
        id = paymentRoute[1];
      } else if (paymentRoute && request.method === 'POST' && paymentRoute[2]) {
        command = { sync: 'sync', cancel: 'cancel', refunds: 'refund' }[paymentRoute[2]];
        scope = command === 'refund' ? 'refunds:create' : 'payments:write';
        id = paymentRoute[1];
      } else throw new PaymentError(404, 'RESOURCE_NOT_FOUND', 'Endpoint is unavailable.');
      if (id && !uuid(id))
        throw new PaymentError(400, 'VALIDATION_ERROR', 'Invalid resource identifier.');
      const client = await verifyServiceToken(
        request.headers.get('Authorization')?.replace(/^Bearer /, ''),
        jwks,
        scope,
      );
      let body = {};
      if (request.method === 'POST') {
        const raw = await request.text();
        if (new TextEncoder().encode(raw).length > 16384)
          throw new PaymentError(413, 'CONTENT_TOO_LARGE', 'Request is too large.');
        try {
          body = raw ? JSON.parse(raw) : {};
        } catch {
          throw new PaymentError(400, 'VALIDATION_ERROR', 'Invalid JSON.');
        }
        if (!body || typeof body !== 'object' || Array.isArray(body))
          throw new PaymentError(400, 'VALIDATION_ERROR', 'Invalid request body.');
      }
      let input = id ? { id } : {};
      if (command === 'create' || command === 'refund') {
        const key = request.headers.get('Idempotency-Key');
        if (!uuid(key))
          throw new PaymentError(400, 'VALIDATION_ERROR', 'A UUID idempotency key is required.');
        if (command === 'create') input = { ...validateCreate(body), key };
        else {
          if (
            !Number.isInteger(body.amount) ||
            body.amount <= 0 ||
            body.amount > 2147483647 ||
            typeof body.reason !== 'string' ||
            body.reason.trim().length < 3 ||
            body.reason.length > 200 ||
            Object.keys(body).some((k) => !['amount', 'reason'].includes(k))
          )
            throw new PaymentError(422, 'VALIDATION_ERROR', 'Invalid refund details.');
          input = { id, key, amount: body.amount, reason: body.reason.trim() };
        }
      } else if (Object.keys(body).length)
        throw new PaymentError(422, 'VALIDATION_ERROR', 'No request fields are expected.');
      let result = await store.dispatch(client, command, input);
      if (['create', 'sync', 'cancel'].includes(command)) {
        await worker.payments(result.id);
        result = await store.dispatch(client, 'get', { id: result.id });
      }
      if (['create', 'get', 'sync', 'cancel'].includes(command)) result = bank.qr(result);
      return json(result, command === 'create' ? 201 : command === 'refund' ? 202 : 200);
    } catch (error) {
      const code = error.code;
      const status =
        error instanceof PaymentError
          ? error.status
          : code === 'PT404'
            ? 404
            : code === 'PT403'
              ? 403
              : ['PT409', 'PT410'].includes(code)
                ? 409
                : ['22023', '23514', '22P02', '23502'].includes(code)
                  ? 422
                  : 503;
      const publicCode =
        error instanceof PaymentError
          ? error.code
          : code === 'PT410'
            ? 'CHECKOUT_EXPIRED'
            : status === 409
              ? 'IDEMPOTENCY_CONFLICT'
              : status === 404
                ? 'RESOURCE_NOT_FOUND'
                : status === 403
                  ? 'FORBIDDEN'
                  : status === 422
                    ? 'VALIDATION_ERROR'
                    : 'SERVICE_UNAVAILABLE';
      return new Response(
        JSON.stringify({
          success: false,
          error: {
            code: publicCode,
            message:
              error instanceof PaymentError
                ? error.message
                : 'Payment operation could not be completed.',
            details: null,
          },
          meta: { requestId },
        }),
        {
          status,
          headers: {
            'Content-Type': 'application/json',
            'Cache-Control': 'no-store',
            'X-Request-ID': requestId,
          },
        },
      );
    }
  };
}
