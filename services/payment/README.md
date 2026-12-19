# AbsoluteCinema Payment Service

TypeScript on Node.js 22.13+, Express 5, Knex 3/pg, Zod 4, pino and generated
OpenAPI 3.1. The deployed API is `https://absolutecinema-payments.onrender.com/api/v1`.
Swagger UI is `/api-docs/`, machine-readable specification `/api-docs/openapi.json`.

## Boundaries and contracts

Payment owns its Render PostgreSQL database. AP Bank stays on Supabase and is
accessed only by its scoped merchant HTTPS API; Core uses Payment's REST API.
No Bank/Core data is read by SQL. The existing payment, refund, idempotency,
bank-reference and signed webhook contracts are retained. Valid credentials with
insufficient scope return 403 as required by the shared conventions.

The public DTO whitelists payment/refund fields and the Bank status summary;
private payer attempts, worker leases and provider errors stay server-side.
Zod schemas in `src/schemas.ts` are shared with the OpenAPI generator.

Bank-backed endpoints are `POST /payments`, `GET /payments/:id`,
`POST /payments/:id/sync`, `POST /payments/:id/cancel`,
`POST /payments/:id/refunds` and `GET /refunds/:id` under `/api/v1`.
The service also exposes `GET /health` and `GET /ready`. See the
[Payment API guide](../../docs/api/payment-api.md) for request and callback flow.

## Quality gates and deployment

From the repository root:

```sh
npm ci
npm run check
npm run test:coverage -w services/payment
npm run test:bank
npm run openapi:check -w services/payment
npm run build -w apps/web
```

`npm run check` runs lint, the unmodified repository format check, strict TypeScript
and Vitest tests, including Payment's API and migration-preservation tests.
Render explicitly installs check tools with `npm ci --include=dev` even when
`NODE_ENV=production`. Its build command runs all the commands above with `&&`, so a failure stops
deployment. Check and test commands use command-scoped `NODE_ENV=test` so React
tests load the test-capable build; the production environment and service startup
remain unchanged. Render root directory is the repository root; start command is
`npm run start -w services/payment`. Startup runs Knex migrations before listening
on `0.0.0.0:$PORT`. No paid pre-deploy job or separate worker is required.

Use root `render.yaml` for new deployments. Existing hosted environment secrets
remain in Render. See `.env.example` for the required Bank/Core settings, pool TLS
and paused delivery. Set `CORS_ORIGIN` to comma-separated allowed browser origins
when browser access is required; the default accepts server-to-server requests
and does not authorize any cross-origin browser site. Request bodies are capped
at 16 KiB; API requests are rate-limited. Credentials and request bodies are never
included in HTTP logs. Request and correlation IDs are accepted after validation
and propagated to Bank requests.

## Knex migrations and existing data

Committed `migrations/*.js` are the executable schema source of truth. Existing
Knex migrations are not rewritten. Migration `20261210000100` adopts the already
deployed `pay_*` schema by verifying its legacy migration checksum and required
tables. It does not recreate tables, reset balances, transform references, clear
leases, delete events or reseed data. On a fresh database, Knex executes the
immutable `sql/001_payment_service.sql` bundle and records its legacy checksum
for compatibility. Never edit that applied bundle: add a new Knex migration.

The legacy simulator `payment.*` schema is retained for local Core integration;
the Bank adapter uses the modular `pay_*` schemas documented in
`docs/database/payment.dbml`. There are no cross-service foreign keys.
Key Bank-backed tables are `pay_checkout.payment`, `pay_provider.operation`,
`pay_refunds.refund`, `pay_access.idempotency` and `pay_delivery.outbox`.
The local simulator uses `payment.simulated_transactions`.

```sh
npm run db:migrate -w services/payment
npm run db:seed -w services/payment
```

The Payment seed inserts missing reference-client data only. It never resets
financial rows or reactivates a disabled client. The adoption migration's
`down()` intentionally retains financial tables and the legacy checksum marker;
rolling its Knex history entry back permits re-adoption and older application
binaries to read the same records. Do not use destructive legacy-schema rollback
or a database reset as an application deployment rollback.

Tests populate legacy payments, provider operations, refunds, idempotency records
and the outbox, migrate through Knex/pg using PostgreSQL protocol, and compare
every financial row before and after. An unknown legacy checksum fails safely.
Snapshot import is allowed only into an empty destination and preserves IDs and
JSON payloads while resetting process leases; it never deletes source data.

## Core not hosted yet

Set `PAY_CORE_DELIVERY_ENABLED=false` and omit `PAY_CORE_WEBHOOK_URL` until Core
has a real HTTPS callback URL. Events remain durable and unclaimed. Configure
Core with its private Ed25519 signing JWK, `PAYMENT_MODE=ap-bank`,
`PAYMENT_API_URL=https://absolutecinema-payments.onrender.com/api/v1` and the same
webhook secret. Payment holds public JWKS only. Enable callback delivery after
Core's webhook is deployed; no substitute callback destination is used.

## Local simulator

Docker Compose explicitly selects `PAYMENT_MODE=simulated`, preserving the
existing local Core capture/refund workflow with `SERVICE_API_KEY`. The simulator
is refused in production. To test the bank-backed adapter locally, select
`PAYMENT_MODE=ap-bank`, set the documented `PAY_*` values and use an isolated
Payment PostgreSQL database. HTTP/TLS-disabled development requires both
`PAY_LOCAL=true` and a non-production environment.

The deployed Bank-backed API exposes payment and refund operations only. Background
processing starts automatically inside the service; it has no HTTP trigger. Local
cinema simulator compatibility is not part of this deployed API or its OpenAPI.
Historical simulator tables are retained; removing an endpoint does not erase data.

## OpenAPI and tests

```sh
npm run openapi:generate -w services/payment
npm run openapi:check -w services/payment
npm run test:payments
```

Payment coverage enforces the documented 60% minimum for TypeScript statements
and lines, including the startup module and retained local adapter. Coverage reports
are written to `services/payment/coverage/`.

OpenAPI is generated from the request/response Zod schemas and validated with
Redocly. Vitest/Supertest exercise the real Express router. Bank financial tests
execute the unchanged Bank production SQL in a separate embedded database.

## Free Render behavior and backups

Free web services sleep while idle, delaying jobs and callbacks. Queued work
resumes on wake; Core must reconcile uncertain timeouts with stable references.
Free PostgreSQL expires after 30 days and has no managed backups. The currently
displayed expiry is 9 January 2027. Export records before expiry or arrange an
approved hosting change. See https://render.com/docs/free.

`npm run db:export -w services/payment -- /secure/payment.json` and `db:import`
use the same Knex/pg adapter. Source override `PAY_DATA_SOURCE_DATABASE_URL` is
export-only. Backups exclude Bank credentials but contain private financial
records; keep them outside Git. Public database networking remains blocked, so
run exports through an authorized private connection. No hosting change grants
blanket internet database access.
