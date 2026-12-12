import { describe, expect, it } from 'vitest';
import type { BookingTicket } from '../../customer/api/bookings';
import { parseCheckInCode } from './checkInCode';
import { bookingCodePattern, ticketQrText, ticketStatusAt } from './tickets';

const ticket: BookingTicket = {
  id: '00000000-0000-4000-8000-000000000010',
  bookingCode: 'AB3DE7K9P2',
  movieTitle: 'Tên phim',
  posterUrl: null,
  cinemaName: 'Rạp',
  auditoriumName: 'Phòng',
  startsAt: '2026-12-06T12:00:00.000Z',
  endsAt: '2026-12-06T14:00:00.000Z',
  serverTime: '2026-12-06T13:00:00.000Z',
  ticketStatus: 'valid',
  paymentStatus: 'paid',
  canCancel: false,
  cancelUntil: '2026-12-06T12:00:00.000Z',
  refundStatus: null,
  seats: [
    { rowNo: 1, colNo: 2 },
    { rowNo: 27, colNo: 3 },
  ],
  combos: [],
  totalAmount: 100_000,
};

describe('ticket QR and validity', () => {
  it('encodes the public ticket details in Vietnam time', () => {
    expect(ticketQrText(ticket).split(' | ')).toEqual([
      'Mã vé: AB3DE7K9P2',
      expect.stringMatching(/^Giờ chiếu: .*19:00.*2026$/),
      'Chỗ ngồi: A2, AA3',
      'Rạp: Rạp',
      'Phòng chiếu: Phòng',
    ]);
  });

  it('keeps the QR readable and scannable for check-in when a credential is available', () => {
    const showtimeId = '12a18bb7-fde7-4437-a8d9-687166220a43';
    const qrToken = 'a'.repeat(64);
    const qr = ticketQrText({ ...ticket, showtimeId, qrToken });

    expect(qr.startsWith(`${ticketQrText(ticket)} | `)).toBe(true);
    expect(parseCheckInCode(qr, '')).toEqual({ showtimeId, qrToken });
    expect(parseCheckInCode(ticketQrText(ticket), showtimeId)).toBeNull();
  });

  it('keeps a valid ticket active through the screening and expires it at the exact end', () => {
    const end = Date.parse(ticket.endsAt);
    expect(ticketStatusAt(ticket, Date.parse(ticket.startsAt))).toBe('valid');
    expect(ticketStatusAt(ticket, end - 1)).toBe('valid');
    expect(ticketStatusAt(ticket, end)).toBe('expired');
    expect(ticket.paymentStatus).toBe('paid');
  });

  it('preserves the Core status for cancelled, pending and expired bookings', () => {
    for (const status of ['cancelled', 'pending', 'expired'] as const) {
      expect(ticketStatusAt({ ...ticket, ticketStatus: status }, Date.parse(ticket.endsAt))).toBe(
        status,
      );
    }
  });

  it('recognizes actual Crockford Base32 booking codes', () => {
    expect(bookingCodePattern.test(ticket.bookingCode)).toBe(true);
    expect(bookingCodePattern.test('123456789O')).toBe(false);
    expect(bookingCodePattern.test('12345678901')).toBe(false);
  });
});
