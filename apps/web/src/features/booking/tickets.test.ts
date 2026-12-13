import { describe, expect, it } from 'vitest';
import { parseCheckInCode } from '../../../../../services/shared/check-in-code.js';
import type { BookingTicket } from '../../customer/api/bookings';
import { bookingCodePattern, ticketQrText, ticketStatusAt } from './tickets';

const ticket = {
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
} satisfies BookingTicket;

describe('ticket QR and validity', () => {
  it('encodes only the public ticket values with the start and end in Vietnam time', () => {
    expect(ticketQrText(ticket)).toBe(
      'AB3DE7K9P2 | 19:00–21:00 06/12/2026 | A2, AA3 | Rạp | Phòng',
    );
  });

  it('includes both dates when the screening ends the next day', () => {
    const qr = ticketQrText({
      ...ticket,
      startsAt: '2026-12-06T16:00:00.000Z',
      endsAt: '2026-12-06T18:00:00.000Z',
    });
    expect(qr.split(' | ')[1]).toBe('23:00 06/12/2026 – 01:00 07/12/2026');
  });

  it('keeps the QR readable and scannable for check-in when a credential is available', () => {
    const showtimeId = '12a18bb7-fde7-4437-a8d9-687166220a43';
    const qrToken = 'a'.repeat(64);
    const qr = ticketQrText({ ...ticket, showtimeId, qrToken });

    expect(qr).toBe(`${ticketQrText(ticket)} | AC1:EqGLt_3nRDeo2WhxZiIKQw:${'q'.repeat(42)}o`);
    expect(parseCheckInCode(qr, '')).toEqual({ showtimeId, qrToken });
    expect(parseCheckInCode(ticketQrText(ticket), showtimeId)).toBeNull();
    expect(
      parseCheckInCode(ticketQrText({ ...ticket, auditoriumName: qrToken }), showtimeId),
    ).toBeNull();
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
