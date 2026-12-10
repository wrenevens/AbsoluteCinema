# Payment standards refactor — validation report

Date: 11 December 2026 (Asia/Saigon).

## Scope

The runtime uses strict TypeScript through tsx, Express 5, Zod 4, Knex 3 with pg,
pino/pino-http, helmet, explicit CORS, body/rate limits and generated OpenAPI 3.1.
The former JavaScript HTTP server, postgres.js connection and custom migration
runner are removed from production. The legacy SQL runner exists only as a test
fixture to reproduce the already-deployed database for upgrade tests.

## Checks before redeployment

- `npm ci`: passed against the root workspace lockfile.
- `npm run check`: passed — lint, the unchanged repository `format:check`, strict
  TypeScript and 359 Vitest tests across 23 files. All new Payment runtime source
  is under the existing TypeScript include; no typechecking suppressions added.
- Payment contributes 49 cases: financial acceptance, Express/Supertest behavior,
  Knex migration preservation, snapshot/JSON round trips, JWT security and Zod
  boundary validation.
- `npm run test:bank`: 14 passed.
- `npm run openapi:check -w services/payment`: generated schema consistency and
  Redocly OpenAPI validation passed without warnings.
- `npm run build -w apps/web`: passed. Its existing large-bundle warning remains.
- Production dependency audit: zero advisories. One low advisory remains in the
  full development dependency tree.

## Preservation and compatibility

The immutable financial SQL bundle has not changed. Existing Bank and Core SQL
migrations and the original two Payment Knex migrations are unchanged. The new
Knex adoption migration verifies the deployed legacy checksum and required tables;
it does not recreate, transform, seed, delete or reset financial records.

Tests populate a legacy database with payment capture, queued refund, provider
operation, idempotency and outbox rows, run Knex migration adoption, and compare
all financial rows. Rollback/re-adoption retains them. Unknown legacy checksums
fail safely. Snapshots retain logical Bank references and JSON; the reference seed
does not reset records or reactivate disabled clients.

Fourteen Bank source files have mechanical Prettier-only changes in a separate
formatting commit; comparison against Prettier applied to their original content
passed. Bank schema migrations and deployed Bank runtime are untouched. The 14
Bank regression tests passed. Core source changes outside Payment are formatting
only; the existing Core payment REST/JWT/webhook consumer remains compatible.

The public Bank status DTO now strips private attempts and processing fields.
A valid service JWT with insufficient scope returns 403, as the shared API
conventions require; malformed or invalid credentials still return 401. These
response clarifications are documented in the generated OpenAPI and API guide.

Docker Compose keeps the existing development-only simulated capture/refund
adapter; production explicitly refuses simulated mode. Render builds from the
repository root with the same required check commands chained with `&&` before
starting the typed service. No formatter rule was disabled or weakened.

## Hosted verification

The existing hosted payment has been captured through its authenticated read API
before deployment. After redeployment, compare its identifiers, amount, status,
deadline and Bank reference, then run hosted API smoke checks. Core is not hosted,
so callbacks remain explicitly paused and queued. Hosted paid debit/refund and
Core booking/webhook end-to-end verification are not claimed by this report.

## Hosted results and enforced coverage

The typed service was deployed successfully at runtime commit cce9b0b. Both
GitHub CI jobs passed. The existing hosted payment was compared with its captured
pre-migration state: its ID, booking ID, amount, currency, state, timestamps,
cancellation flag, provider and Bank reference were unchanged. All 18 expanded
hosted checks passed, including Swagger/OpenAPI, Zod rejection of unknown fields,
body size limits, CORS, request/correlation IDs, authentication, fixed Bank QR
creation, idempotency, scope rejection, cancellation and the worker trigger. No
payer was approved or debited. Core callbacks remain paused until Core is hosted.

Render's first build correctly stopped before deployment because production npm
installation omitted the lint tools. The build now uses `npm ci --include=dev`;
all required gates then passed before the typed service started.

The documented backend coverage requirement is measured and enforced at 60% for
lines, statements, branches and functions in CI and the Render build. All 49
Payment cases pass with V8 coverage. Measured coverage: 75.3% lines, 72.93%
statements, 68.15% branches and 73.55% functions. Startup and the retained local
adapter remain included in the report; untested lines are not hidden.
