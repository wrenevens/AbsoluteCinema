import type { Knex } from 'knex';
import { config } from '../../config.js';
import { ApiError } from '../../http/errors.js';

export async function simulatePayment(path: string, body: object, expected: string) {
  if (!config.payment.serviceKey)
    throw new ApiError(503, 'PAYMENT_UNAVAILABLE', 'Payment service is unavailable.');
  let response: Response;
  try {
    response = await fetch(
      new URL('/api/v1/internal/simulated-payments/' + path, config.payment.url),
      {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json', 'X-Service-Key': config.payment.serviceKey },
        body: JSON.stringify(body),
        signal: AbortSignal.timeout(2500),
      },
    );
  } catch {
    throw new ApiError(503, 'PAYMENT_UNAVAILABLE', 'Payment service is unavailable.');
  }
  if (response.status === 409)
    throw new ApiError(409, 'PAYMENT_CONFLICT', 'Payment cannot be processed.');
  const result = (response.ok ? await response.json().catch(() => null) : null) as {
    data?: { status?: string };
  } | null;
  if (result?.data?.status !== expected) {
    throw new ApiError(503, 'PAYMENT_UNAVAILABLE', 'Payment service is unavailable.');
  }
}

export async function processRefunds(db: Knex, payment = simulatePayment) {
  for (let index = 0; index < 10; index += 1) {
    const processed = await db.transaction(async (trx) => {
      const refund = await trx('core.booking_refunds')
        .whereNull('refunded_at')
        .whereNotNull('amount')
        .where('next_attempt_at', '<=', trx.fn.now())
        .whereNotExists(
          trx('core.booking_payments as payment')
            .select('payment.booking_id')
            .whereRaw('?? = ??', ['payment.booking_id', 'core.booking_refunds.booking_id']),
        )
        .orderBy('next_attempt_at')
        .forUpdate()
        .skipLocked()
        .first('booking_id', 'amount');
      if (!refund) return false;
      const query = trx('core.booking_refunds').where({ booking_id: refund.booking_id });
      try {
        await payment(refund.booking_id + '/refund', { amount: refund.amount }, 'refunded');
        await query.update({ refunded_at: trx.fn.now() });
      } catch {
        await query.update({
          attempt_count: trx.raw('attempt_count + 1'),
          next_attempt_at: trx.raw("clock_timestamp() + interval '1 minute'"),
        });
      }
      return true;
    });
    if (!processed) break;
  }
}
