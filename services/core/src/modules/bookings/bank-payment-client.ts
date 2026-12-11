import { randomUUID } from 'node:crypto';
import { importJWK, SignJWT, type JWK } from 'jose';
import { z } from 'zod';
import { ApiError } from '../../http/errors.js';
import { bankPaymentSchema, bankRefundSchema } from './bank-payment.schemas.js';

export type BankPayment = z.infer<typeof bankPaymentSchema>;
export type BankPaymentClient = Awaited<ReturnType<typeof createBankPaymentClient>>;

export async function createBankPaymentClient(options: {
  url: string;
  privateJwk: JWK;
  fetcher?: typeof fetch;
}) {
  const signingKey = await importJWK(options.privateJwk, 'EdDSA');
  async function call<T>(
    schema: z.ZodType<T>,
    path: string,
    scope: string,
    method = 'GET',
    body?: object,
    key?: string,
  ): Promise<T> {
    const token = await new SignJWT({ scope: [scope] })
      .setProtectedHeader({ alg: 'EdDSA', typ: 'JWT', kid: options.privateJwk.kid })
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
        redirect: 'error',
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
      data?: unknown;
      error?: { code?: string };
    } | null;
    if (!response.ok || !result?.success || !result.data) {
      throw new ApiError(
        response.status === 409 ? 409 : 503,
        result?.error?.code ?? 'PAYMENT_UNAVAILABLE',
        'Payment could not be confirmed.',
      );
    }
    const parsed = schema.safeParse(result.data);
    if (!parsed.success)
      throw new ApiError(503, 'PAYMENT_UNAVAILABLE', 'Invalid payment service response.');
    return parsed.data;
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
    ) => call(bankPaymentSchema, '/payments', 'payments:create', 'POST', input, key),
    sync: (id: string) =>
      call(bankPaymentSchema, `/payments/${id}/sync`, 'payments:write', 'POST', {}),
    cancel: (id: string) =>
      call(bankPaymentSchema, `/payments/${id}/cancel`, 'payments:write', 'POST', {}),
    refund: (id: string, amount: number, key: string) =>
      call(
        bankRefundSchema,
        `/payments/${id}/refunds`,
        'refunds:create',
        'POST',
        { amount, reason: 'Cinema booking cancellation' },
        key,
      ),
    refundStatus: (id: string) => call(bankRefundSchema, `/refunds/${id}`, 'payments:read'),
  };
}
