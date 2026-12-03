import type { AdminApi } from './contracts';
import { branches, genres, movies, pricingRules, rooms } from './dataset';
import type { Branch, Genre, Movie, PricingRule, Room } from './types';

/**
 * Mutate an array in place so module-level references held by the admin pages
 * (for example `rows: movies` in list-page configs) see hydrated data.
 */
function replaceInPlace<T>(target: T[], incoming: T[]): void {
  target.splice(0, target.length, ...incoming);
}

/**
 * Pull the domains the backend already exposes into the mock dataset.
 * Domains that are not implemented yet stay on their seeded data, so the
 * portal remains usable while Core is built out.
 */
export async function hydrateAdminDataset(api: AdminApi): Promise<string[]> {
  const tasks: Array<Promise<string>> = [
    api.branches.list({ limit: 100 }).then((page) => {
      if (page.items.length > 0) {
        replaceInPlace(branches as unknown as Branch[], page.items);
      }
      return 'branches';
    }),
    api.genres.list({ limit: 100 }).then((page) => {
      if (page.items.length > 0) {
        replaceInPlace(genres as unknown as Genre[], page.items);
      }
      return 'genres';
    }),
    api.movies.list({ limit: 100 }).then((page) => {
      if (page.items.length > 0) {
        replaceInPlace(movies as unknown as Movie[], page.items);
      }
      return 'movies';
    }),
    api.rooms.list({ limit: 100 }).then((page) => {
      if (page.items.length > 0) {
        replaceInPlace(rooms as unknown as Room[], page.items);
      }
      return 'rooms';
    }),
    api.pricingRules.list({ limit: 100 }).then((page) => {
      if (page.items.length > 0) {
        replaceInPlace(pricingRules as unknown as PricingRule[], page.items);
      }
      return 'pricing-rules';
    }),
  ];

  const results = await Promise.allSettled(tasks);
  return results
    .filter((result): result is PromiseFulfilledResult<string> => result.status === 'fulfilled')
    .map((result) => result.value);
}
