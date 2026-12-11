import { randomUUID } from 'node:crypto';
import { importJWK, SignJWT, type JWK } from 'jose';
import { ApiError } from '../../http/errors.js';

export type BankPayment = {
  id: string;
  bookingId: string;
  amount: number;
  currency: 'VND';
  status: 'pending' | 'succeeded' | 'cancelled' | 'expired';
  expiresAt: string;
  succeededAt?: string;
  qr?: { payload: string; bankUrl: string };
};
export type BankRefund = {
  id: string;
  paymentId: string;
  bookingId: string;
  amount: number;
  status: 'pending' | 'succeeded';
};
export type BankPaymentClient = ReturnType<typeof createBankPaymentClient>;

export function createBankPaymentClient(options: {
  url: string;
  privateJwk: string | undefined;
  fetcher?: typeof fetch;
}) {
  async function call<T>(
    path: string,
    scope: string,
    method = 'GET',
    body?: object,
    key?: string,
  ): Promise<T> {
    if (!options.privateJwk)
      throw new ApiError(503, 'PAYMENT_UNAVAILABLE', 'Payment credentials are not configured.');
    const jwk = JSON.parse(options.privateJwk) as JWK;
    const signingKey = await importJWK(jwk, 'EdDSA');
    const token = await new SignJWT({ scope: [scope] })
      .setProtectedHeader({ alg: 'EdDSA', typ: 'JWT', kid: jwk.kid })
      .setIssuer('core-service')
      .setSubject('absolute-cinema-core')
      .setAudience('payment-service')
      .setIssuedAt()
      .setExpirationTime('60s')
      .setJti(randomUUID())
      .sign(signingKey);
    let response: Response;
    try {
      // Preserve the configured /api/v1 base path on the standalone Payment service.
      response = await (options.fetcher ?? fetch)(options.url.replace(/\/+$/, '') + path, {
        method,
        headers: {
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/json',
          ...(key ? { 'Idempotency-Key': key } : {}),
        },
        body: body ? JSON.stringify(body) : undefined,
        signal: AbortSignal.timeout(15000),
      });
    } catch {
      throw new ApiError(503, 'PAYMENT_UNAVAILABLE', 'Payment outcome is awaiting verification.');
    }
    const result = (await response.json().catch(() => null)) as {
      success?: boolean;
      data?: T;
      error?: { code?: string };
    } | null;
    if (!response.ok || !result?.success || !result.data) {
      throw new ApiError(
        response.status === 409 ? 409 : 503,
        result?.error?.code ?? 'PAYMENT_UNAVAILABLE',
        'Payment could not be confirmed.',
      );
    }
    return result.data;
  }
  return {
    create: (
      input: {
        bookingId: string;
        amount: number;
        currency: 'VND';
        description: string;
        expiresAt: string;
      },
      key: string,
    ) => call<BankPayment>('/payments', 'payments:create', 'POST', input, key),
    sync: (id: string) => call<BankPayment>(`/payments/${id}/sync`, 'payments:write', 'POST', {}),
    cancel: (id: string) =>
      call<BankPayment>(`/payments/${id}/cancel`, 'payments:write', 'POST', {}),
    refund: (id: string, amount: number, key: string) =>
      call<BankRefund>(
        `/payments/${id}/refunds`,
        'refunds:create',
        'POST',
        { amount, reason: 'Cinema booking cancellation' },
        key,
      ),
    refundStatus: (id: string) => call<BankRefund>(`/refunds/${id}`, 'payments:read'),
  };
}
