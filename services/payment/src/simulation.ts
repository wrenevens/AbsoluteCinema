import { createHash, timingSafeEqual } from 'node:crypto';
import { Router } from 'express';
import type { Knex } from 'knex';
import { z } from 'zod';
import { ApiError } from './http/errors.js';

export const simulationParams = z.object({ bookingId: z.uuid() });
const amount = z.number().int().min(0).max(2147483647);
export const simulationCharge = z.strictObject({ amount, expiresAt: z.iso.datetime() });
export const simulationRefund = z.strictObject({ amount });
const digest = (value: string) => createHash('sha256').update(value).digest();

export function createSimulationRouter(db: Knex, serviceKey?: string, refundOnly = false) {
  const router = Router();
  router.use('/internal/simulated-payments', (req, _res, next) => {
    const supplied = req.header('X-Service-Key');
    if (!serviceKey || !supplied || !timingSafeEqual(digest(supplied), digest(serviceKey))) {
      throw new ApiError(401, 'UNAUTHORIZED', 'Invalid service credentials.');
    }
    next();
  });

  if (!refundOnly)
    router.put('/internal/simulated-payments/:bookingId', async (req, res) => {
      const id = simulationParams.safeParse(req.params);
      const body = simulationCharge.safeParse(req.body);
      if (!id.success || !body.success)
        throw new ApiError(422, 'VALIDATION_ERROR', 'Invalid simulated payment.');
      const { amount: value, expiresAt } = body.data;
      await db.transaction(async (trx) => {
        const table = () => trx('payment.simulated_transactions');
        if (new Date(expiresAt) > new Date()) {
          await table()
            .insert({ booking_id: id.data.bookingId, amount: value })
            .onConflict('booking_id')
            .ignore();
        }
        const record = await table().where({ booking_id: id.data.bookingId }).first('amount');
        if (!record) throw new ApiError(409, 'CHECKOUT_EXPIRED', 'The checkout expired.');
        if (record.amount !== value)
          throw new ApiError(409, 'PAYMENT_CONFLICT', 'Payment amount does not match.');
      });
      res.json({ success: true, data: { status: 'succeeded' }, meta: null });
    });

  router.put('/internal/simulated-payments/:bookingId/refund', async (req, res) => {
    const id = simulationParams.safeParse(req.params);
    const body = simulationRefund.safeParse(req.body);
    if (!id.success || !body.success)
      throw new ApiError(422, 'VALIDATION_ERROR', 'Invalid simulated refund.');
    const { amount: value } = body.data;
    await db.transaction(async (trx) => {
      const query = trx('payment.simulated_transactions').where({ booking_id: id.data.bookingId });
      const record = await query.clone().forUpdate().first('amount', 'refund_amount');
      if (!record) throw new ApiError(404, 'RESOURCE_NOT_FOUND', 'Payment not found.');
      if (
        value > record.amount ||
        (record.refund_amount !== null && record.refund_amount !== value)
      ) {
        throw new ApiError(409, 'REFUND_CONFLICT', 'Refund amount does not match.');
      }
      if (record.refund_amount === null)
        await query.update({ refund_amount: value, refunded_at: trx.fn.now() });
    });
    res.json({ success: true, data: { status: 'refunded' }, meta: null });
  });
  return router;
}
