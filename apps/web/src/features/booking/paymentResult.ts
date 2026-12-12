import { formatDate, formatTime } from '../../lib/format';

export const paymentResultPath = '/booking/result';

export interface PaymentReceipt {
  bookingCode: string;
  movieTitle: string;
  posterUrl?: string | null;
  cinemaName: string;
  auditoriumName: string;
  startsAt: string;
  seats: readonly string[];
  totalAmount: number;
}

export interface PaymentResultState {
  status: 'paid';
  receipt: PaymentReceipt;
}

const zonedTimestamp = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d+)?(?:Z|[+-]\d{2}:\d{2})$/;

export function formatReceiptShowtime(startsAt: string) {
  return `${formatTime(startsAt)} · ${formatDate(startsAt)}`;
}

function hasText(value: unknown): value is string {
  return typeof value === 'string' && value.trim().length > 0;
}

export function readPaymentReceipt(state: unknown): PaymentReceipt | undefined {
  const result = state as Partial<PaymentResultState> | null;
  const receipt = result?.receipt;
  if (
    result?.status !== 'paid' ||
    !receipt ||
    !hasText(receipt.bookingCode) ||
    !hasText(receipt.movieTitle) ||
    !hasText(receipt.cinemaName) ||
    !hasText(receipt.auditoriumName) ||
    !hasText(receipt.startsAt) ||
    !zonedTimestamp.test(receipt.startsAt) ||
    !Number.isFinite(Date.parse(receipt.startsAt)) ||
    (receipt.posterUrl != null && typeof receipt.posterUrl !== 'string') ||
    !Array.isArray(receipt.seats) ||
    !receipt.seats.length ||
    !receipt.seats.every(hasText) ||
    !Number.isSafeInteger(receipt.totalAmount) ||
    receipt.totalAmount < 0
  ) {
    return undefined;
  }

  return receipt;
}
