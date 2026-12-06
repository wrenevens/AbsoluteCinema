import { apiClient } from '../../services/apiClient';
import { readCoreData, type CorePage } from './core';

export interface BookingTicket {
  id: string;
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
  paymentStatus: 'pending' | 'paid' | 'unconfirmed';
  canCancel: boolean;
  cancelUntil: string | null;
  refundStatus: 'pending' | 'refunded' | null;
  seats: { rowNo: number; colNo: number }[];
  combos: { name: string; quantity: number }[];
}

function authorized(token: string, signal?: AbortSignal): RequestInit {
  return { headers: { Authorization: `Bearer ${token}` }, signal };
}

export const customerBookingsApi = {
  lookup(token: string, bookingCode: string, signal: AbortSignal) {
    return readCoreData<BookingTicket>('/bookings/lookup', {
      ...authorized(token, signal),
      method: 'POST',
      body: JSON.stringify({ bookingCode }),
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
