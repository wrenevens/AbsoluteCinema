import { queryOptions, skipToken } from '@tanstack/react-query';
import { apiClient, type ApiResponse, type Pagination } from '../../services/apiClient';

export interface Cinema {
  id: string;
  name: string;
  city: string;
}

export interface Auditorium {
  id: string;
  cinemaId: string;
  name: string;
}

export interface BookingVenue extends Cinema {
  auditoriums: Auditorium[];
}

export const seatLabels = {
  regular: 'Ghế thường',
  vip: 'Ghế VIP',
  couple: 'Ghế đôi',
} as const;

export type SeatType = keyof typeof seatLabels;

export interface SeatLayout {
  auditoriumId: string;
  width: number;
  height: number;
  seats: { id: string; rowNo: number; colNo: number; type: SeatType }[];
}

async function allPages<T>(path: string, signal: AbortSignal) {
  const items: T[] = [];
  let page = 1;
  let totalPages: number;
  do {
    const response = await apiClient<ApiResponse<T[], { pagination: Pagination }>>(
      `${path}?page=${page}&limit=100&sortBy=name&sortOrder=asc`,
      { signal },
    );
    items.push(...response.data);
    totalPages = response.meta.pagination.totalPages;
    page += 1;
  } while (page <= totalPages);
  return items;
}

async function detail<T>(path: string, signal: AbortSignal) {
  const response = await apiClient<ApiResponse<T>>(path, { signal });
  return response.data;
}

export const bookingVenues = queryOptions({
  queryKey: ['booking', 'venues'],
  queryFn: async ({ signal }) => {
    const cinemas = await allPages<Cinema>('/cinemas', signal);
    return Promise.all(
      cinemas.map(async (cinema): Promise<BookingVenue> => ({
        ...cinema,
        auditoriums: await allPages<Auditorium>(
          `/cinemas/${encodeURIComponent(cinema.id)}/auditoriums`,
          signal,
        ),
      })),
    );
  },
});

export function auditoriumDetail(id?: string) {
  return queryOptions({
    queryKey: ['auditoriums', id],
    queryFn: id
      ? ({ signal }) => detail<Auditorium>(`/auditoriums/${encodeURIComponent(id)}`, signal)
      : skipToken,
  });
}

export function cinemaDetail(id?: string) {
  return queryOptions({
    queryKey: ['cinemas', id],
    queryFn: id
      ? ({ signal }) => detail<Cinema>(`/cinemas/${encodeURIComponent(id)}`, signal)
      : skipToken,
  });
}

export function auditoriumSeatLayout(id: string) {
  return queryOptions({
    queryKey: ['auditoriums', id, 'seat-layout'],
    queryFn: async ({ signal }) => {
      const layout = await detail<SeatLayout>(
        `/auditoriums/${encodeURIComponent(id)}/seats/layout`,
        signal,
      );
      if (layout.auditoriumId !== id)
        throw new Error('Seat layout belongs to a different auditorium.');
      return layout;
    },
  });
}

export function seatLabel(row: number, column: number) {
  let letters = '';
  while (row > 0) {
    row -= 1;
    letters = String.fromCharCode(65 + (row % 26)) + letters;
    row = Math.floor(row / 26);
  }
  return `${letters}${column}`;
}
