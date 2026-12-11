import { apiClient } from '../../services/apiClient';
import { withBookingSession } from './bookingSession';
import { readCoreData, type CorePage } from './core';

export interface BookingTicket {
  id: string;
  showtimeId?: string;
  qrToken?: string;
  bookingCode: string;
  movieTitle: string;
  posterUrl: string | null;
  cinemaName: string;
  auditoriumName: string | null;
  startsAt: string;
  endsAt: string;
  serverTime: string;
  totalAmount: number;
  ticketStatus: 'pending' | 'valid' | 'expired' | 'cancelled';
  paymentStatus: 'pending' | 'paid' | 'unconfirmed' | 'reconciling';
  paymentMethod?: 'simulated' | 'ap-bank';
  payment?: {
    status:
      'requested' | 'pending' | 'reconciliation_pending' | 'succeeded' | 'cancelled' | 'expired';
    cancelRequested: boolean;
    qr: { payload: string; bankUrl: string } | null;
  } | null;
  canCancel: boolean;
  cancelUntil: string | null;
  refundStatus: 'pending' | 'refunded' | null;
  seats: { rowNo: number; colNo: number }[];
  combos: { name: string; quantity: number }[];
}

export type PublicBookingTicket = Omit<
  BookingTicket,
  'id' | 'showtimeId' | 'qrToken' | 'paymentMethod' | 'payment'
>;

type CheckoutInput = {
  showtimeId: string;
  seatIds: string[];
  combos: { comboId: string; quantity: number }[];
  contactName: string;
  contactEmail: string;
  contactPhone: string;
};

function guestBookingKey(id: string) {
  return `absolute-cinema:guest-booking:${id}`;
}

export function isGuestBooking(id: string) {
  return sessionStorage.getItem(guestBookingKey(id)) === 'true';
}

function bookingPath(id: string) {
  return `/bookings/${encodeURIComponent(id)}`;
}

export interface BookingContactProof {
  code: string;
  contactEmail: string;
  contactPhone: string;
}

function authorized(token: string, signal?: AbortSignal): RequestInit {
  return { headers: { Authorization: `Bearer ${token}` }, signal };
}

export const customerBookingsApi = {
  checkout(input: CheckoutInput, key: string, guest: boolean) {
    return withBookingSession(async (headers) => {
      const result = await readCoreData<{ bookingId: string }>('/bookings', {
        method: 'POST',
        headers: { ...headers, 'Idempotency-Key': key },
        body: JSON.stringify(input),
      });
      if (guest) sessionStorage.setItem(guestBookingKey(result.bookingId), 'true');
      return result;
    }, guest);
  },

  getGuest(id: string, signal: AbortSignal) {
    return withBookingSession(
      (headers) => readCoreData<BookingTicket>(bookingPath(id), { headers, signal }),
      true,
    );
  },

  pay(id: string) {
    return withBookingSession(
      (headers) => readCoreData(`${bookingPath(id)}/payment`, { headers, method: 'POST' }),
      isGuestBooking(id),
    );
  },

  cancelGuest(id: string) {
    return withBookingSession(
      (headers) =>
        readCoreData<BookingTicket>(`${bookingPath(id)}/cancel`, { headers, method: 'POST' }),
      true,
    );
  },

  lookup(proof: BookingContactProof, signal: AbortSignal) {
    return readCoreData<PublicBookingTicket>('/bookings/lookup', {
      credentials: 'omit',
      signal,
      method: 'POST',
      body: JSON.stringify(proof),
    });
  },

  cancelByContact(proof: BookingContactProof) {
    return readCoreData<PublicBookingTicket>('/bookings/lookup/cancel', {
      credentials: 'omit',
      method: 'POST',
      body: JSON.stringify(proof),
    });
  },

  get(token: string, id: string, signal: AbortSignal) {
    return readCoreData<BookingTicket>(
      `/bookings/${encodeURIComponent(id)}`,
      authorized(token, signal),
    );
  },

  list(token: string, page: number, signal: AbortSignal) {
    return apiClient<CorePage<BookingTicket>>(
      `/me/bookings?page=${page}`,
      authorized(token, signal),
    );
  },

  cancel(token: string, id: string) {
    return readCoreData<BookingTicket>(`/bookings/${encodeURIComponent(id)}/cancel`, {
      ...authorized(token),
      method: 'POST',
    });
  },
};
