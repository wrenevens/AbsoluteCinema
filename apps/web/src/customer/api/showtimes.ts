import { apiClient } from '../../services/apiClient';
import { bookingAccessToken } from '../../features/auth/session';
import { bookingSession } from '../../features/booking/live';
import { readCoreData, type CorePage } from './core';
import type { SeatLayout } from './venues';

export type ShowtimeFormat = '2D' | '3D' | 'IMAX';
export type SeatStatus = 'available' | 'booked' | 'selected' | 'held';

export interface PublicShowtime {
  id: string;
  movieId: string;
  movieTitle: string;
  startsAt: string;
  endsAt: string;
  format: ShowtimeFormat;
  status: 'scheduled' | 'on_sale' | 'started';
  canSelect: boolean;
  cinemaId: string;
  cinemaName: string;
  city: string | null;
  auditoriumId: string | null;
  auditoriumName: string | null;
  width: number | null;
  height: number | null;
}

export interface ShowtimeLayout extends PublicShowtime {
  auditoriumId: string;
  auditoriumName: string;
  width: number;
  height: number;
  seats: (SeatLayout['seats'][number] & {
    status: SeatStatus;
    price: number | null;
    heldUntil: string | null;
  })[];
}

type CoreSeat = Omit<ShowtimeLayout['seats'][number], 'id' | 'status'> & {
  seatId: string;
  status: 'available' | 'held' | 'sold';
};
type CoreSeatLayout = Omit<ShowtimeLayout, 'seats'> & { seats: CoreSeat[] };

async function bookingSessionHeaders() {
  const token = await bookingAccessToken();
  return {
    'X-Booking-Session': bookingSession(),
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
  };
}

function showtimePath(id: string) {
  return `/showtimes/${encodeURIComponent(id)}`;
}

export const customerShowtimesApi = {
  async list(movieId: string | undefined, signal: AbortSignal) {
    const items: PublicShowtime[] = [];
    const params = new URLSearchParams({ limit: '100' });
    if (movieId) params.set('movieId', movieId);
    for (let page = 1; ; page++) {
      params.set('page', String(page));
      const response = await apiClient<CorePage<PublicShowtime>>(`/showtimes?${params}`, {
        signal,
      });
      items.push(...response.data);
      if (page >= response.meta.pagination.totalPages) return items;
    }
  },

  async getSeats(id: string, signal?: AbortSignal): Promise<ShowtimeLayout> {
    const layout = await readCoreData<CoreSeatLayout>(`${showtimePath(id)}/seats`, {
      headers: await bookingSessionHeaders(),
      signal,
    });
    return {
      ...layout,
      seats: layout.seats.map(({ seatId, status, ...seat }) => ({
        ...seat,
        id: seatId,
        status: status === 'sold' ? 'booked' : seat.heldUntil ? 'selected' : status,
      })),
    };
  },

  async setHold(id: string, seatIds: string[]) {
    const path = `${showtimePath(id)}/hold`;
    const headers = await bookingSessionHeaders();
    if (seatIds.length === 0) {
      await apiClient<void>(path, { method: 'DELETE', headers });
    } else {
      await readCoreData<{ seatIds: string[]; expiresAt: string }>(path, {
        method: 'PUT',
        headers,
        body: JSON.stringify({ seatIds }),
      });
    }
    return this.getSeats(id);
  },
};
