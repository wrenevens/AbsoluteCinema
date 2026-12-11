import type { AdminApi, ReadResource } from './contracts';
import { branches, genres, movies, pricingRules, rooms, showtimes } from './dataset';
import type { Branch, Genre, Movie, PricingRule, Room, Showtime } from './types';

async function all<T>(resource: Pick<ReadResource<T>, 'list'>): Promise<T[]> {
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
  for (const rows of [branches, genres, movies, rooms, pricingRules, showtimes]) {
    rows.splice(0, rows.length);
  }
}
export async function hydrateAdminDataset(
  api: AdminApi,
  cinemaId?: string,
  active = () => true,
): Promise<string[]> {
  const [b, g, m, r, prices] = await Promise.all([
    all(api.branches),
    all(api.genres),
    all(api.movies),
    all(api.rooms),
    all(api.pricingRules),
  ]);
  const byMovie = new Map(m.map((movie) => [movie.id, movie.title]));
  const byRoom = new Map(r.map((room) => [room.id, room.name]));
  const schedules = await Promise.all(
    b
      .filter(({ id }) => !cinemaId || id === cinemaId)
      .map(async (branch) => {
        const entries = await all<Showtime>({
          list: (query) => api.showtimes.list({ ...query, branchId: branch.id }),
        });
        return entries.map((entry) => ({
          ...entry,
          branch: branch.name,
          movie: byMovie.get(entry.movieId) ?? '—',
          room: byRoom.get(entry.roomId ?? '') ?? '—',
        }));
      }),
  );
  if (!active()) return [];
  for (const branch of b) branch.rooms = r.filter((room) => room.branchId === branch.id).length;
  for (const genre of g)
    genre.movieCount = m.filter((movie) => movie.genres.includes(genre.name)).length;
  replace(branches as unknown as Branch[], b);
  replace(genres as unknown as Genre[], g);
  replace(movies as unknown as Movie[], m);
  replace(rooms as unknown as Room[], r);
  replace(pricingRules as unknown as PricingRule[], prices);
  replace(
    showtimes as unknown as Showtime[],
    schedules.flat().sort((left, right) => right.start.localeCompare(left.start)),
  );
  return ['branches', 'genres', 'movies', 'rooms', 'pricingRules', 'showtimes'];
}
