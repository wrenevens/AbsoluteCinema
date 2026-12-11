import { contextHeaders } from './context.js';
import { errorCode } from './errors.js';
import type { BankOutcome, BankProvider, PaymentJob, PaymentView, RefundJob } from './models.js';
import { PaymentError } from './security.js';

export class APBank implements BankProvider {
  private url: string;
  private publishableKey: string;
  private bankKey: string;
  private appUrl: string;
  private fetcher: typeof fetch;
  constructor({
    url,
    publishableKey,
    bankKey,
    appUrl,
    fetcher = fetch,
  }: {
    url: string;
    publishableKey: string;
    bankKey: string;
    appUrl: string;
    fetcher?: typeof fetch;
  }) {
    this.url = url;
    this.publishableKey = publishableKey;
    this.bankKey = bankKey;
    this.appUrl = appUrl;
    this.fetcher = fetcher;
  }
  async call(command: string, input: object): Promise<BankOutcome> {
    let response;
    try {
      response = await this.fetcher(`${this.url}/rest/v1/rpc/ap_bank_partner`, {
        method: 'POST',
        headers: {
          ...contextHeaders(),
          apikey: this.publishableKey,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ bank_key: this.bankKey, command, input }),
        signal: AbortSignal.timeout(6000),
      });
    } catch {
      throw new PaymentError(503, 'PROVIDER_UNAVAILABLE', 'Bank outcome requires verification.');
    }
    const data = await response.json().catch(() => null);
    if (!response.ok) {
      const missing = response.status === 404 || errorCode(data) === 'PT404';
      throw new PaymentError(
        missing ? 404 : 503,
        missing ? 'PROVIDER_NOT_FOUND' : 'PROVIDER_UNAVAILABLE',
        'Bank outcome requires verification.',
      );
    }
    if (!data || typeof data !== 'object')
      throw new PaymentError(502, 'PROVIDER_INVALID_RESPONSE', 'Invalid bank response.');
    return data as BankOutcome;
  }
  create(payment: PaymentJob) {
    return this.call('create_checkout', {
      reference: payment.bank_reference,
      amount: String(payment.amount),
      description: payment.description,
      expiresAt: payment.expires_at,
    });
  }
  status(payment: Pick<PaymentJob, 'bank_reference'>) {
    return this.call('payment_status', { reference: payment.bank_reference });
  }
  submit(attempt: string, key: string) {
    return this.call('submit_payment', { attempt_id: attempt, request_key: key });
  }
  cancel(payment: PaymentJob) {
    return this.call('cancel_payment', { reference: payment.bank_reference });
  }
  refund(refund: RefundJob) {
    return this.call('refund_payment', {
      reference: refund.bank_reference,
      refund_id: refund.id,
      amount: String(refund.amount),
    });
  }
  qr(payment: PaymentView): PaymentView {
    if (
      payment.status !== 'pending' ||
      payment.cancelRequested ||
      payment.bank?.status !== 'open'
    ) {
      return { ...payment, qr: null };
    }
    const url = new URL(this.appUrl);
    url.searchParams.set('pay', payment.providerReference);
    return {
      ...payment,
      qr: { payload: `apbank:pay:${payment.providerReference}`, bankUrl: url.href },
    };
  }
}
