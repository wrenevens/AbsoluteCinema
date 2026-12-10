import type {
  BankOutcome,
  BankProvider,
  PaymentJob,
  RefundJob,
  OutboxJob,
  Worker,
} from './models.js';
import type { PaymentStore } from './store.js';
import { errorCode } from './errors.js';
import { hmac } from './security.js';

export function createWorker({
  store,
  bank,
  webhooks,
  deliveryEnabled = true,
  fetcher = fetch,
  now = () => Date.now(),
}: {
  store: PaymentStore;
  bank: BankProvider;
  webhooks: Record<string, { url?: string; secret: string }>;
  deliveryEnabled?: boolean;
  fetcher?: typeof fetch;
  now?: () => number;
}): Worker {
  async function operation(
    payment: { id: string },
    kind: string,
    reference: string,
    execute: (id: string) => Promise<BankOutcome>,
  ): Promise<BankOutcome> {
    const op = await store.worker<{ id: string; result?: BankOutcome }>('operation', {
      id: payment.id,
      kind,
      reference,
    });
    if (op.result) return op.result;
    const result = await execute(op.id);
    await store.worker('operation_result', { id: op.id, result });
    return result;
  }
  async function processPayment(payment: PaymentJob) {
    let result: BankOutcome;
    try {
      try {
        result = await bank.status(payment);
      } catch (error) {
        if (errorCode(error) !== 'PROVIDER_NOT_FOUND') throw error;
        if (Date.parse(payment.expires_at) <= now()) {
          // Bank enforces the same deadline, including delayed create requests.
          result = { status: 'expired', id: payment.bank_reference };
        } else
          result = await operation(payment, 'create', payment.bank_reference, () =>
            bank.create(payment),
          );
      }
      if (
        result.status === 'open' &&
        (payment.cancel_requested || Date.parse(payment.expires_at) <= now())
      ) {
        result = await operation(payment, 'cancel', payment.bank_reference, () =>
          bank.cancel(payment),
        );
      } else if (result.status === 'open') {
        const attempt = result.attempts?.find(
          (a) => a.status === 'approved' && Date.parse(a.expiresAt) > now(),
        );
        if (attempt) {
          await operation(payment, 'submit', attempt.id, (key) => bank.submit(attempt.id, key));
          result = await bank.status(payment);
        }
      }
      await store.worker('payment_result', { id: payment.id, lease: payment.lease_id, result });
    } catch (error) {
      await store.worker('payment_error', {
        id: payment.id,
        lease: payment.lease_id,
        error: errorCode(error) || 'PROVIDER_UNAVAILABLE',
      });
    }
  }
  async function payments(id?: string) {
    const batch = await store.worker<PaymentJob[]>('claim_payments', id ? { id } : {});
    // Small concurrency cap bounds bank connections, CPU and function duration.
    for (let i = 0; i < batch.length; i += 2)
      await Promise.all(batch.slice(i, i + 2).map(processPayment));
    return batch.length;
  }
  async function refunds() {
    const batch = await store.worker<RefundJob[]>('claim_refunds');
    for (const refund of batch) {
      try {
        const result = await operation({ id: refund.payment_id }, 'refund', refund.id, () =>
          bank.refund(refund),
        );
        await store.worker('refund_result', { id: refund.id, lease: refund.lease_id, result });
      } catch (error) {
        await store.worker('refund_result', {
          id: refund.id,
          lease: refund.lease_id,
          error: errorCode(error) || 'PROVIDER_UNAVAILABLE',
        });
      }
    }
    return batch.length;
  }
  async function events() {
    // A not-yet-hosted Core must leave durable events unclaimed for later delivery.
    if (!deliveryEnabled) return 0;
    const batch = await store.worker<OutboxJob[]>('claim_events');
    for (const event of batch) {
      try {
        const target = webhooks[event.client_id];
        if (!target?.url || !target.secret || target.secret.length < 32)
          throw Error('WEBHOOK_NOT_CONFIGURED');
        const timestamp = String(Math.floor(now() / 1000));
        const body = JSON.stringify({
          eventId: event.id,
          eventType: event.type,
          occurredAt: event.created_at,
          source: 'payment-service',
          version: 1,
          data: event.payload,
        });
        const signature = await hmac(target.secret, `${timestamp}.${event.id}.${body}`);
        const response = await fetcher(target.url, {
          method: 'POST',
          redirect: 'error',
          headers: {
            'Content-Type': 'application/json',
            'X-Webhook-Timestamp': timestamp,
            'X-Webhook-Event-Id': event.id,
            'X-Webhook-Signature': `v1=${signature}`,
          },
          body,
          signal: AbortSignal.timeout(5000),
        });
        if (!response.ok) throw Error(`WEBHOOK_HTTP_${response.status}`);
        await store.worker('event_result', { id: event.id, lease: event.lease_id, ok: true });
      } catch {
        await store.worker('event_result', {
          id: event.id,
          lease: event.lease_id,
          ok: false,
          error: 'WEBHOOK_DELIVERY_FAILED',
        });
      }
    }
    return batch.length;
  }
  return {
    payments,
    refunds,
    events,
    async run() {
      return { payments: await payments(), refunds: await refunds(), events: await events() };
    },
  };
}
