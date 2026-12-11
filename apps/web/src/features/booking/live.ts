import { readCoreData } from '../../customer/api/core';
import { bookingAccessToken } from '../auth/session';

export type Showtime = {
  id: string;
  movieId: string;
  cinemaId: string;
  auditoriumId: string;
  startsAt: string;
  endsAt: string;
  format: string;
  status: string;
};
export type Seat = {
  seatId: string;
  rowNo: number;
  colNo: number;
  type: string;
  status: 'available' | 'held' | 'sold';
};
export type LiveBooking = {
  bookingId: string;
  showtimeId: string;
  code: string;
  status: string;
  totalAmount: number;
  expiresAt: string;
  qrToken?: string;
  refund?: { amount: number; status: string } | null;
  payment?: {
    id?: string;
    status: string;
    cancelRequested?: boolean;
    bank?: { recipient: string };
    qr?: { payload: string; bankUrl: string };
  } | null;
};
export function bookingSession() {
  const key = 'cinema-booking-session';
  let value =
    sessionStorage.getItem(key) ?? sessionStorage.getItem('absolute-cinema:booking-session');
  if (!value || !/^[A-Za-z0-9_-]{43}$/.test(value)) {
    value = btoa(String.fromCharCode(...crypto.getRandomValues(new Uint8Array(32))))
      .replaceAll('+', '-')
      .replaceAll('/', '_')
      .replace(/=+$/, '');
  }
  sessionStorage.setItem(key, value);
  return value;
}
export async function bookingRequest<T>(
  path: string,
  method = 'GET',
  body?: object,
  key?: string,
  bookingId?: string,
) {
  const guest = bookingId && sessionStorage.getItem(`cinema-booking-guest:${bookingId}`) === 'true';
  const token = guest ? undefined : await bookingAccessToken();
  const headers: Record<string, string> = { 'X-Booking-Session': bookingSession() };
  if (token) headers.Authorization = `Bearer ${token}`;
  if (key) headers['Idempotency-Key'] = key;
  const result = await readCoreData<T>(path, {
    method,
    headers,
    body: body ? JSON.stringify(body) : undefined,
  });
  if (path === '/bookings' && result && typeof result === 'object' && 'bookingId' in result)
    sessionStorage.setItem(`cinema-booking-guest:${result.bookingId}`, String(!token));
  return result;
}
