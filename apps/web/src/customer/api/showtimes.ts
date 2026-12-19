import { apiClient, apiPage } from '../../services/apiClient';
import { withBookingSession } from './bookingSession';
import { readCoreData } from './core';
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
  status: 'scheduled' | 'on_sale' | 'started' | 'completed';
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
  serverTime?: string;
  nextChangeAt?: string;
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
      const response = await apiPage<PublicShowtime>(`/showtimes?${params}`, {
        signal,
      });
      items.push(...response.data);
      if (page >= response.meta.pagination.totalPages) return items;
    }
  },

  async getSeats(id: string, signal?: AbortSignal): Promise<ShowtimeLayout> {
    const layout = await withBookingSession((headers) =>
      readCoreData<CoreSeatLayout>(`${showtimePath(id)}/seats`, { headers, signal }),
    );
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
    await withBookingSession((headers) =>
      seatIds.length === 0
        ? apiClient<void>(path, { method: 'DELETE', headers })
        : apiClient<void>(path, { method: 'PUT', headers, body: JSON.stringify({ seatIds }) }),
    );
    return this.getSeats(id);
  },
};
