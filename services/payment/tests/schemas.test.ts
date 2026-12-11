import { describe, expect, test } from 'vitest';
import { randomUUID } from 'node:crypto';
import { createPaymentSchema, refundRequestSchema, paymentSchema } from '../src/schemas.js';

const valid = () => ({
  bookingId: randomUUID(),
  amount: 120000,
  currency: 'VND',
  description: 'Cinema booking',
  expiresAt: '2027-01-01T10:00:00+07:00',
});
describe('Payment Zod boundary validation', () => {
  test('normalizes a valid deadline to UTC without changing the amount', () => {
    const result = createPaymentSchema.parse(valid());
    expect(result.expiresAt).toBe('2027-01-01T03:00:00.000Z');
    expect(result.amount).toBe(120000);
  });
  test.each([
    ['zero money', { amount: 0 }],
    ['fractional VND', { amount: 1.5 }],
    ['overflow amount', { amount: 2147483648 }],
    ['coerced string amount', { amount: '120000' }],
    ['unsupported currency', { currency: 'USD' }],
    ['non-UUID booking', { bookingId: 'booking-1' }],
    ['deadline without offset', { expiresAt: '2027-01-01T10:00:00' }],
    ['unknown recipient override', { recipient: randomUUID() }],
    ['blank description', { description: '  ' }],
  ])('rejects %s', (_name, override) => {
    expect(createPaymentSchema.safeParse({ ...valid(), ...override }).success).toBe(false);
  });
  test('rejects an empty reason and a forged refund payment binding', () => {
    expect(refundRequestSchema.safeParse({ amount: 1000, reason: '' }).success).toBe(false);
    expect(
      refundRequestSchema.safeParse({
        amount: 1000,
        reason: 'Customer request',
        paymentId: randomUUID(),
      }).success,
    ).toBe(false);
  });
  test('public DTO strips private provider attempts, leases and errors', () => {
    const result = paymentSchema.parse({
      id: randomUUID(),
      bookingId: randomUUID(),
      amount: 1000,
      currency: 'VND',
      status: 'pending',
      expiresAt: '2027-01-01',
      createdAt: '2026-12-11',
      cancelRequested: false,
      provider: 'ap-bank',
      providerReference: randomUUID(),
      bank: { status: 'open', attempts: [{ payer: 'private' }] },
      succeededAt: null,
      qr: { payload: 'apbank:pay:test', bankUrl: 'https://ap-bank.vercel.app/' },
      lease_id: randomUUID(),
      last_error: 'private provider error',
    });
    expect(result).not.toHaveProperty('lease_id');
    expect(result).not.toHaveProperty('last_error');
    expect(result.bank).not.toHaveProperty('attempts');
  });
});
