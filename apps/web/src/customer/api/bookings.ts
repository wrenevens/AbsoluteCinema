import { apiClient } from '../../services/apiClient';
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
  paymentStatus: 'pending' | 'paid' | 'unconfirmed';
  canCancel: boolean;
  cancelUntil: string | null;
  refundStatus: 'pending' | 'refunded' | null;
  seats: { rowNo: number; colNo: number }[];
  combos: { name: string; quantity: number }[];
}

export type PublicBookingTicket = Omit<BookingTicket, 'id' | 'showtimeId' | 'qrToken'>;

export interface BookingContactProof {
  code: string;
  contactEmail: string;
  contactPhone: string;
}

function authorized(token: string, signal?: AbortSignal): RequestInit {
  return { headers: { Authorization: `Bearer ${token}` }, signal };
}

export const customerBookingsApi = {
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
