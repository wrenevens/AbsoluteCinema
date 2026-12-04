import { describe, expect, it } from 'vitest';
import { formatReceiptShowtime, readPaymentReceipt, type PaymentReceipt } from './paymentResult';

const receipt: PaymentReceipt = {
  bookingCode: 'AC-EXAMPLE-1234',
  movieTitle: 'Train to Busan',
  cinemaName: 'Cinema Central',
  auditoriumName: 'Room 1',
  startsAt: '2026-12-12T12:30:00Z',
  seats: ['F7', 'F8'],
  totalAmount: 240_000,
};

describe('payment receipt route state', () => {
  it('accepts a paid receipt with no poster', () => {
    expect(readPaymentReceipt({ status: 'paid', receipt })).toBe(receipt);
  });

  it.each([
    null,
    { status: 'paid' },
    { status: 'pending', receipt },
    { status: 'failed', receipt },
  ])('rejects missing or unconfirmed results', (state) => {
    expect(readPaymentReceipt(state)).toBeUndefined();
  });

  it.each([
    { startsAt: '2026-12-12T12:30:00' },
    { startsAt: 'invalid' },
    { totalAmount: -1 },
    { totalAmount: 99.5 },
    { seats: [] },
    { seats: [' '] },
  ])('rejects invalid receipt details', (invalidDetails) => {
    expect(
      readPaymentReceipt({ status: 'paid', receipt: { ...receipt, ...invalidDetails } }),
    ).toBeUndefined();
  });

  it('formats UTC timestamps in Vietnam time', () => {
    expect(formatReceiptShowtime(receipt.startsAt)).toContain('19:30');
  });
});
