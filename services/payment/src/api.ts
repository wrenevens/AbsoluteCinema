import { Router, type Request, type Response } from 'express';
import type { JWK } from 'jose';
import type { BankProvider, RefundView, Worker } from './models.js';
import type { PaymentStore } from './store.js';
import { PaymentError, verifyServiceToken } from './security.js';
import {
  createPaymentSchema,
  refundRequestSchema,
  emptySchema,
  uuidSchema,
  paymentSchema,
  refundSchema,
} from './schemas.js';
export interface PaymentRoutes {
  store: PaymentStore;
  bank: BankProvider;
  worker: Worker;
  jwks: { keys: JWK[] };
}
export function createPaymentRouter({ store, bank, worker, jwks }: PaymentRoutes) {
  const router = Router();
  const client = (req: Request, scope: string) =>
    verifyServiceToken(req.header('Authorization')?.replace(/^Bearer /, ''), jwks, scope);
  const id = (value: unknown) => {
    const parsed = uuidSchema.safeParse(value);
    if (!parsed.success)
      throw new PaymentError(400, 'VALIDATION_ERROR', 'A UUID resource identifier is required.');
    return parsed.data;
  };
  const key = (req: Request) => {
    const parsed = uuidSchema.safeParse(req.header('Idempotency-Key'));
    if (!parsed.success)
      throw new PaymentError(400, 'VALIDATION_ERROR', 'A UUID idempotency key is required.');
    return parsed.data;
  };
  const ok = (res: Response, data: unknown, status = 200) =>
    res.status(status).json({ success: true, data, meta: null });
  router.post('/payments', async (req, res) => {
    const principal = await client(req, 'payments:create');
    const input = { ...createPaymentSchema.parse(req.body), key: key(req) };
    const payment = await store.dispatch(principal, 'create', input);
    await worker.payments(payment.id);
    ok(
      res,
      paymentSchema.parse(bank.qr(await store.dispatch(principal, 'get', { id: payment.id }))),
      201,
    );
  });
  router.get('/payments/:id', async (req, res) => {
    const principal = await client(req, 'payments:read');
    ok(
      res,
      paymentSchema.parse(
        bank.qr(await store.dispatch(principal, 'get', { id: id(req.params.id) })),
      ),
    );
  });
  for (const command of ['sync', 'cancel'])
    router.post('/payments/:id/' + command, async (req, res) => {
      const principal = await client(req, 'payments:write');
      emptySchema.parse(req.body ?? {});
      const payment = await store.dispatch(principal, command, { id: id(req.params.id) });
      await worker.payments(payment.id);
      ok(
        res,
        paymentSchema.parse(bank.qr(await store.dispatch(principal, 'get', { id: payment.id }))),
      );
    });
  router.post('/payments/:id/refunds', async (req, res) => {
    const principal = await client(req, 'refunds:create');
    const input = { id: id(req.params.id), ...refundRequestSchema.parse(req.body), key: key(req) };
    ok(res, refundSchema.parse(await store.dispatch<RefundView>(principal, 'refund', input)), 202);
  });
  router.get('/refunds/:id', async (req, res) => {
    const principal = await client(req, 'payments:read');
    ok(
      res,
      refundSchema.parse(
        await store.dispatch<RefundView>(principal, 'refund_status', { id: id(req.params.id) }),
      ),
    );
  });
  return router;
}
