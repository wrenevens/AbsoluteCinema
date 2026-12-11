import { queryOptions, type QueryClient } from '@tanstack/react-query';
import { adminApi } from './index';
import type { ReadResource } from './contracts';

async function all<T>(
  resource: ReadResource<T>,
  signal: AbortSignal,
  query: { branchId?: string } = {},
): Promise<T[]> {
  const first = await resource.list({ ...query, page: 1, limit: 100 }, signal);
  const items = [...first.items];
  for (let page = 2; page <= first.meta.totalPages; page++) {
    items.push(...(await resource.list({ ...query, page, limit: 100 }, signal)).items);
  }
  return items;
}

const catalogKey = ['admin', 'catalog'] as const;

export const catalogQueries = {
  branches: (branchId?: string | null) =>
    queryOptions({
      queryKey: [...catalogKey, 'branches', branchId ?? null],
      queryFn: async ({ signal }) => {
        if (!branchId) return all(adminApi.branches, signal);
        const branch = await adminApi.branches.get(branchId, signal);
        return branch ? [branch] : [];
      },
    }),
  rooms: (branchId: string) =>
    queryOptions({
      queryKey: [...catalogKey, 'rooms', branchId],
      queryFn: ({ signal }) => all(adminApi.rooms, signal, { branchId }),
    }),
  genres: () =>
    queryOptions({
      queryKey: [...catalogKey, 'genres'],
      queryFn: ({ signal }) => all(adminApi.genres, signal),
    }),
  movies: () =>
    queryOptions({
      queryKey: [...catalogKey, 'movies'],
      queryFn: ({ signal }) => all(adminApi.movies, signal),
    }),
  pricingRules: () =>
    queryOptions({
      queryKey: [...catalogKey, 'pricingRules'],
      queryFn: ({ signal }) => all(adminApi.pricingRules, signal),
    }),
};

export function refreshCatalog(
  client: QueryClient,
  domain: keyof typeof catalogQueries,
  branchId?: string,
) {
  const key: string[] = [...catalogKey, domain];
  if (domain === 'rooms' && branchId) key.push(branchId);
  return client.invalidateQueries({ queryKey: key }, { throwOnError: true });
}
