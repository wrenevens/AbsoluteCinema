import { describe, it, vi } from 'vitest';

describe.skipIf(process.env.RUN_POSTGRES_TESTS !== '1')('Core on PostgreSQL', () => {
  // The existing standalone checks close their connection pools after each run.
  it.each([
    ['pending account registration', () => import('./auth.pending.postgres.integration.js')],
    ['booking and refund policy', () => import('./booking-policy.postgres.integration.js')],
    ['customer bookings', () => import('./customer-bookings.postgres.integration.js')],
    [
      'booking operations and reporting',
      () => import('./local-operations.postgres.integration.js'),
    ],
    ['movie catalog', () => import('./movies.postgres.integration.js')],
    ['sales catalog and check-in', () => import('./sales-catalog.postgres.integration.js')],
    ['historical demo sales', () => import('./demo-sales.postgres.integration.js')],
    ['analytics accounting and API contract', () => import('./analytics.postgres.integration.js')],
  ] as const)(
    'checks %s',
    async (_name, check) => {
      vi.stubEnv('NODE_ENV', 'development');
      vi.resetModules();
      try {
        await check();
      } finally {
        vi.unstubAllEnvs();
      }
    },
    30_000,
  );
});
