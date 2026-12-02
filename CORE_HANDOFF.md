# AbsoluteCinema — Core CRUD development handoff

## Run locally (Windows PowerShell)

From the repository root, using Node.js 22+ and Docker Desktop:

```powershell
Copy-Item .env.example .env # only if .env does not already exist
npm ci
docker compose up -d
npm run db:migrate -w services/core
npm run db:seed -w services/core
npm run dev -w services/core
```

**Warning:** the development seed resets Core data, including bookings. Skip it on
an existing database you need to preserve. Back up before applying migrations.
Use a fresh local test database for the smoke suite. Existing Docker Compose is
unchanged; it starts infrastructure only, not application services.

- Core: http://localhost:3000/health
- Database ready: http://localhost:3000/ready
- Swagger: http://localhost:3000/api-docs
- Runtime OpenAPI JSON: http://localhost:3000/openapi.json
- Demo admin credentials: `SEED_ADMIN_EMAIL` and `SEED_ADMIN_PASSWORD` in `.env`
  (the example uses `admin@cinema.local` and `Admin@123456` for local use only).
  Login in Swagger and copy `data.accessToken` into Authorize (Bearer scheme).

### Temporary React UI

In a separate terminal:

```powershell
cd apps/core-demo
npm install
npm run dev
```

Open http://localhost:5173. Login, choose a resource in the left navigation,
select existing records or enter JSON from the sample, and submit CRUD requests.
The UI uses React, Vite, React Router Data Router, and TanStack Query. It is a
minimal API console for integration rather than the final customer/admin UI;
no final seat-map editor, shadcn theme, react-hook-form or final visual flow.
The UI has its own package.json and is deliberately not added to the existing
npm workspace/lockfile; generate and commit its lockfile after local install.

### Suggested smoke workflow

1. Log in as seeded admin; create cinema, then auditorium under that cinema.
2. Add seats or PUT the whole layout; test an overlapping couple seat.
3. Create a genre, then movie referencing its ID; create a combo.
4. Read/update a seat price for format + type.
5. POST a showtime with those IDs, future UTC times and `on_sale` status.
6. GET the showtime seat map; POST holds if desired, then create a pending
   booking with seat IDs and combo quantities. Try booking the same seat again.
7. Cancel pending booking and observe that the seat becomes available again.
8. Read admin booking list/report. No paid transition is available in this build.

### Quality gates

```powershell
npm run format
npm run lint
npm run format:check
npm run typecheck
npm test
$env:RUN_CORE_DB_TESTS='1'
npx vitest run services/core/tests/core-db.integration.test.ts
Remove-Item Env:RUN_CORE_DB_TESTS
```

`npm run format` is needed before PR; formatting was not verified here. The
opt-in DB integration suite writes sample records to the configured DB; only use
an isolated local test DB. Re-seed that DB to clean it after the suite. Existing
mock Genre tests now explicitly inject a test-only write guard; production app
always passes real authentication and authorization.

## Handoff status

- Existing Core/Payment/Notification service boundaries, root npm workspace,
  TypeScript, Knex, PostgreSQL, DTO envelopes, original genre module and original
  migrations are preserved. Payment/Notification source untouched.
- Frozen catalog/venue CRUD implemented; exceptions to the frozen contract
  (prices and archive) are documented in `docs/api/core-draft.md`.
- Draft auth, users, showtimes, holds, bookings and summary reports are connected.
  Multi-table updates use transactions; public data DTOs are allowlisted.
- Request schemas registered into runtime OpenAPI; response schemas for new
  routes are generic envelopes, not complete per-resource DTO documentation.
  Existing genre YAML is retained as baseline; dynamic docs are authoritative.
- Unit/schema tests and an opt-in integration smoke suite added. Full required
  per-module 8 tests, coverage 60%, all security tests, E2E, Lighthouse, cloud
  deployment, Dockerized applications, final SSR and final UI are NOT complete.
- JWT uses Node crypto rather than jose; rate limiter is single-instance memory;
  no final compression, CSP review, email verification, refund, payment or
  notification integration. Additional security audit required before deployment.
- The authoring environment has Node.js but cannot resolve npm registry and has
  no live PostgreSQL. TypeScript syntax/transpilation checked with global compiler;
  actual npm typecheck/lint/tests, migrations and frontend build not run.
  This is an implementation candidate, not a verified release.

## Git suggestion

Create a new branch in the team's existing repository, copy changed files,
review the diff, run the gates, and commit by module. Do not replace the group's
main branch or silently freeze the provisional contract. ZIP has no .git folder
or local secrets. Review schema changes with the booking/payment/frontend owners.
