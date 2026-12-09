import type { AdminApi, ReadResource } from './contracts';
import { branches, genres, movies, pricingRules, rooms } from './dataset';
import type { ListQuery } from './types';

async function all<T>(resource: ReadResource<T>, query?: ListQuery): Promise<T[]> {
  const first = await resource.list({ ...query, page: 1, limit: 100 });
  const items = [...first.items];
  for (let page = 2; page <= first.meta.totalPages; page++) {
    items.push(...(await resource.list({ ...query, page, limit: 100 })).items);
  }
  return items;
}

function replace<T>(target: T[], incoming: T[]) {
  target.length = 0;
  for (const row of incoming) target.push(row);
}

export function clearAdminDataset() {
  for (const rows of [branches, genres, movies, rooms, pricingRules]) rows.length = 0;
}

export async function loadAdminDataset(api: AdminApi, branchId?: string | null) {
  const [cinemas, categories, films, auditoriums, prices] = await Promise.all([
    branchId
      ? api.branches.get(branchId).then((cinema) => (cinema ? [cinema] : []))
      : all(api.branches),
    all(api.genres),
    all(api.movies),
    all(api.rooms, { branchId: branchId ?? undefined }),
    all(api.pricingRules),
  ]);
  return () => {
    for (const branch of cinemas)
      branch.rooms = auditoriums.filter((room) => room.branchId === branch.id).length;
    for (const genre of categories)
      genre.movieCount = films.filter((movie) => movie.genreIds.includes(genre.id)).length;
    replace(branches, cinemas);
    replace(genres, categories);
    replace(movies, films);
    replace(rooms, auditoriums);
    replace(pricingRules, prices);
  };
}
