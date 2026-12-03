/**
 * Adapter-facing dataset used by the admin UI.
 *
 * Pages and components must import admin data from this module, never from
 * `@/admin/data/*` directly. That keeps a single door between the UI and the
 * data source.
 *
 * Today the default source is the seeded mock dataset. When
 * `VITE_ADMIN_DATA_SOURCE=http`, `AdminDataProvider` hydrates the arrays in
 * place from the Core API (see `./hydrate.ts`), so the same UI keeps working
 * while the backend is implemented domain by domain.
 *
 * The async contract the backend should implement lives in `./contracts.ts`.
 */
export * from '@/admin/data/portal';
export * from '@/admin/data/seat-layouts';
