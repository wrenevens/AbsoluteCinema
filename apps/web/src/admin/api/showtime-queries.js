import { queryOptions } from '@tanstack/react-query';
import { requestAll, requestPage } from '@/admin/api/http-client';
import { showtimeCollection } from '@/admin/lib/showtimes';

export const showtimeKey = ['admin', 'showtimes'];

export function cinemaShowtimes(cinemaId) {
  return queryOptions({
    queryKey: [...showtimeKey, cinemaId, 'all'],
    enabled: Boolean(cinemaId),
    queryFn: ({ signal }) => requestAll(showtimeCollection(cinemaId), {}, signal),
  });
}

export function cinemaShowtimePage(cinemaId, page, limit) {
  return queryOptions({
    queryKey: [...showtimeKey, cinemaId, 'page', page, limit],
    enabled: Boolean(cinemaId),
    queryFn: ({ signal }) => requestPage(showtimeCollection(cinemaId), { page, limit }, signal),
  });
}
