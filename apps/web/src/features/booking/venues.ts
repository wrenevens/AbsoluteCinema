import { queryOptions, skipToken } from '@tanstack/react-query';
import {
  customerVenuesApi,
  type Auditorium,
  type Cinema,
  type SeatType,
} from '../../customer/api/venues';

export type { Auditorium, Cinema, SeatLayout, SeatType } from '../../customer/api/venues';

export interface BookingVenue extends Cinema {
  auditoriums: Auditorium[];
}

export const seatLabels = {
  regular: 'Ghế thường',
  vip: 'Ghế VIP',
  couple: 'Ghế đôi',
} as const satisfies Record<SeatType, string>;

export const bookingCinemas = queryOptions({
  queryKey: ['cinemas'],
  queryFn: ({ signal }) => customerVenuesApi.listCinemas(signal),
  staleTime: 60_000,
});

export const bookingVenues = queryOptions({
  queryKey: ['booking', 'venues'],
  queryFn: async ({ client, signal }) => {
    const cinemas = await client.fetchQuery(bookingCinemas);
    return Promise.all(
      cinemas.map(async (cinema): Promise<BookingVenue> => ({
        ...cinema,
        auditoriums: await customerVenuesApi.listAuditoriums(cinema.id, signal),
      })),
    );
  },
});

export function auditoriumDetail(id?: string) {
  return queryOptions({
    queryKey: ['auditoriums', id],
    queryFn: id ? ({ signal }) => customerVenuesApi.getAuditorium(id, signal) : skipToken,
  });
}

export function cinemaDetail(id?: string) {
  return queryOptions({
    queryKey: ['cinemas', id],
    queryFn: id ? ({ signal }) => customerVenuesApi.getCinema(id, signal) : skipToken,
  });
}

export const seatLayoutChannel = 'absolutecinema-seat-layout';

export function auditoriumSeatLayout(id?: string) {
  return queryOptions({
    queryKey: ['auditoriums', id, 'seat-layout'],
    queryFn: id ? ({ signal }) => customerVenuesApi.getSeatLayout(id, signal) : skipToken,
    staleTime: 0,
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
