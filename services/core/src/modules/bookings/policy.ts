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

export function cancellationDeadline(
  booking: { status: string; hold_expires_at: Date },
  showtime: { status: string; start_time: Date },
  policy: BookingPolicy,
): Date | null {
  if (!['on_sale', 'scheduled'].includes(showtime.status)) return null;
  const startsAt = showtime.start_time.getTime();
  if (booking.status === 'pending') {
    return new Date(Math.min(startsAt, booking.hold_expires_at.getTime()));
  }
  if (booking.status === 'paid' && policy.paidCancellationEnabled) {
    const cutoff = startsAt - policy.cancellationCutoffMinutes * 60_000;
    // The existing paid cutoff includes the cutoff millisecond and excludes show start.
    return new Date(Math.min(startsAt, cutoff + 1));
  }
  return null;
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
