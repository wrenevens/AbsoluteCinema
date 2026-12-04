import type { AdminApi, ReadResource } from './contracts';
import { branches, genres, movies, pricingRules, rooms } from './dataset';
import type { Branch, Genre, Movie, PricingRule, Room } from './types';

async function all<T>(resource: ReadResource<T>): Promise<T[]> {
  const first = await resource.list({ page: 1, limit: 100 });
  const items = [...first.items];
  for (let page = 2; page <= first.meta.totalPages; page++) {
    items.push(...(await resource.list({ page, limit: 100 })).items);
  }
  return items;
}
function replace<T>(target: T[], incoming: T[]) {
  target.splice(0, target.length, ...incoming);
}
export function clearAdminDataset() {
  for (const rows of [branches, genres, movies, rooms, pricingRules]) rows.splice(0, rows.length);
}
export async function hydrateAdminDataset(api: AdminApi): Promise<string[]> {
  const [b, g, m, r, prices] = await Promise.all([
    all(api.branches),
    all(api.genres),
    all(api.movies),
    all(api.rooms),
    all(api.pricingRules),
  ]);
  for (const branch of b) branch.rooms = r.filter((room) => room.branchId === branch.id).length;
  for (const genre of g)
    genre.movieCount = m.filter((movie) => movie.genres.includes(genre.name)).length;
  replace(branches as unknown as Branch[], b);
  replace(genres as unknown as Genre[], g);
  replace(movies as unknown as Movie[], m);
  replace(rooms as unknown as Room[], r);
  replace(pricingRules as unknown as PricingRule[], prices);
  return ['branches', 'genres', 'movies', 'rooms', 'pricingRules'];
}
