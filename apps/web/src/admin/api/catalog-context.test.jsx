// @vitest-environment jsdom
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, cleanup, render, screen } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { CatalogBoundary, useAdminCatalog } from './catalog-context';
import { refreshCatalog } from './catalog-queries';
import { adminApi } from './index';

vi.mock('@/admin/app/auth-context', () => ({ useAuth: () => ({}) }));
vi.mock('./index', () => ({
  adminApi: {
    genres: { list: vi.fn() },
    movies: { list: vi.fn() },
    pricingRules: { list: vi.fn() },
  },
}));

afterEach(cleanup);

function MovieCatalog() {
  const { movies, genres } = useAdminCatalog();
  return (
    <p>
      {movies[0].title} · {movies[0].genres[0]} · {genres[0].movieCount}
    </p>
  );
}

it('refreshes only the changed resource and derives genre names and counts from the cache', async () => {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const page = (items) => ({ items, meta: { totalPages: 1 } });
  adminApi.genres.list
    .mockResolvedValueOnce(page([{ id: 'drama', name: 'Drama' }]))
    .mockResolvedValueOnce(page([{ id: 'drama', name: 'New genre name' }]));
  adminApi.movies.list
    .mockResolvedValueOnce(page([{ id: 'movie', title: 'Original', genreIds: ['drama'] }]))
    .mockResolvedValueOnce(page([{ id: 'movie', title: 'Edited', genreIds: ['drama'] }]));
  adminApi.pricingRules.list.mockRejectedValue(new Error('Pricing unavailable'));

  render(
    <QueryClientProvider client={client}>
      <CatalogBoundary resources={['movies', 'genres']}>
        <MovieCatalog />
      </CatalogBoundary>
    </QueryClientProvider>,
  );

  await screen.findByText('Original · Drama · 1');
  await act(() => refreshCatalog(client, 'movies'));
  await screen.findByText('Edited · Drama · 1');
  expect(adminApi.genres.list).toHaveBeenCalledTimes(1);

  await act(() => refreshCatalog(client, 'genres'));
  await screen.findByText('Edited · New genre name · 1');
  expect(adminApi.movies.list).toHaveBeenCalledTimes(2);
  expect(adminApi.pricingRules.list).not.toHaveBeenCalled();
  cleanup();
  client.clear();
});
