import { QueryClient } from '@tanstack/react-query';
import { expect, it, vi } from 'vitest';
import { requestAll, requestPage } from './http-client';
import { cinemaShowtimePage, cinemaShowtimes, showtimeKey } from './showtime-queries';

vi.mock('./http-client', () => ({ requestAll: vi.fn(), requestPage: vi.fn() }));

it('shares the full list and refreshes both list shapes after a showtime change', async () => {
  const client = new QueryClient({ defaultOptions: { queries: { staleTime: 30_000 } } });
  const started = { id: 'showtime', status: 'started' };
  const completed = { ...started, status: 'completed' };
  const all = cinemaShowtimes('cinema');
  const page = cinemaShowtimePage('cinema', 1, 20);
  requestAll.mockResolvedValueOnce([started]).mockResolvedValueOnce([completed]);
  requestPage
    .mockResolvedValueOnce({ items: [started] })
    .mockResolvedValueOnce({ items: [completed] });

  await Promise.all([client.fetchQuery(all), client.fetchQuery(cinemaShowtimes('cinema'))]);
  expect(requestAll).toHaveBeenCalledTimes(1);
  await client.fetchQuery(page);
  await client.invalidateQueries({ queryKey: showtimeKey });

  await expect(client.fetchQuery(all)).resolves.toEqual([completed]);
  await expect(client.fetchQuery(page)).resolves.toEqual({ items: [completed] });
  client.clear();
});
