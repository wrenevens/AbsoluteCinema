import { createHttpAdminApi } from './http';
import { createMockAdminApi } from './mock';
import type { AdminApi } from './contracts';

export * from './contracts';
export type * from './types';
export { hydrateAdminDataset } from './hydrate';

/**
 * Data source switch.
 *
 * - `mock` (default): seeded demo data, no backend required.
 * - `http`: Core API for the domains it already implements, mock for the rest.
 *
 * Set `VITE_ADMIN_DATA_SOURCE=http` in `apps/web/.env.local` to try it.
 */
export const adminDataSource: AdminApi['source'] =
  import.meta.env.VITE_ADMIN_DATA_SOURCE === 'http' ? 'http' : 'mock';

export const adminApi: AdminApi =
  adminDataSource === 'http' ? createHttpAdminApi() : createMockAdminApi();
