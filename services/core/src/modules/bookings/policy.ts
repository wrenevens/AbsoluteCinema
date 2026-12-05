import { Router, type RequestHandler } from 'express';
import type { Knex } from 'knex';
import { z } from 'zod';
import { ok } from '../../http/responses.js';
import { parseOrThrow } from '../../http/validation.js';
import { authorize } from '../../middleware/auth.js';

export const bookingPolicySchema = z.strictObject({
  paidCancellationEnabled: z.boolean(),
  cancellationCutoffMinutes: z.number().int().min(0).max(10080),
  refundPercent: z.number().int().min(0).max(100),
});
type BookingPolicy = z.infer<typeof bookingPolicySchema>;

function policyTable(db: Knex) {
  return db('core.booking_policy').where({ singleton: true });
}

const columns = [
  'paid_cancellation_enabled as paidCancellationEnabled',
  'cancellation_cutoff_minutes as cancellationCutoffMinutes',
  'refund_percent as refundPercent',
];

export async function readBookingPolicy(db: Knex): Promise<BookingPolicy> {
  const policy: BookingPolicy | undefined = await policyTable(db).first(...columns);
  if (!policy) throw new Error('Booking policy has not been migrated.');
  return policy;
}

export function createBookingPolicyRouter(db: Knex, authenticate: RequestHandler) {
  const router = Router();
  const admin = [authenticate, authorize('booking-policy:manage')];
  router.get('/admin/booking-policy', ...admin, async (_req, res) => {
    res.set('Cache-Control', 'no-store');
    ok(res, await readBookingPolicy(db));
  });
  router.put('/admin/booking-policy', ...admin, async (req, res) => {
    const policy = parseOrThrow(bookingPolicySchema, req.body, 422);
    await policyTable(db).update({
      paid_cancellation_enabled: policy.paidCancellationEnabled,
      cancellation_cutoff_minutes: policy.cancellationCutoffMinutes,
      refund_percent: policy.refundPercent,
      updated_at: db.fn.now(),
    });
    res.set('Cache-Control', 'no-store');
    ok(res, policy);
  });
  return router;
}
