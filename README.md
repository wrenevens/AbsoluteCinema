# Cinema Ticket Booking

SOA-based cinema ticket booking system: one React SPA (added later) and three
Express services — **Core**, **Payment**, **Notification** — on PostgreSQL 17 with
Knex 3.

The backend includes the Core booking and operations APIs, a local payment simulator,
and SMTP delivery of QR tickets via Notification.

---

## 1. Quick start

For the local demo, install Docker with Compose and run:

```bash
docker compose --env-file .env.example up -d --build --wait
```

Open [AbsoluteCinema](http://localhost:5173) and use the [demo accounts](#demo-data).
Compose builds the React SPA, starts Core, Payment, Notification, PostgreSQL and
Mailpit, and migrates and seeds an empty local database. It uses simulated payments
and sends demo email to Mailpit at `http://localhost:8025`. Nginx serves the SPA and
proxies API and seat-update WebSocket requests to Core on the same origin.

This stack is for local demos, development and tests. The public deployment uses
Vercel for the SPA, Render for the services and Neon for PostgreSQL.

For custom local settings, copy `.env.example` to `.env` and run
`docker compose up -d --build --wait`. If you change `WEB_PORT`, update the local URL
in `CORS_ORIGIN`, `APP_BASE_URL` and `NOTIFICATION_LINK_ORIGINS` as well.

For frontend hot reload, use Node.js **≥22.22.0** and start only the backend stack
with `docker compose --env-file .env.example up -d --build --wait core`, then run
`npm ci` and `npm run dev:web`. If the Compose web service is already running,
stop that service before starting Vite on port 5173. To run the Node services on
the host, use `docker compose up -d postgres mailpit`, then run `npm ci`,
`npm run db:migrate`, `npm run db:seed:local -w services/core` and `npm run dev`.
`npm run db:seed` explicitly resets the demo Core data. See the
[frontend handoff](./docs/local-backend-handoff.md) for API details.

To point Vite at a different Core instance, copy `apps/web/.env.example` to
`apps/web/.env.local`, set `VITE_CORE_API_URL` to the Core URL ending in `/api/v1`,
and restart Vite. Include the SPA origin in Core's `CORS_ORIGIN`.

Verify:

| URL                              | Expected                     |
| -------------------------------- | ---------------------------- |
| `http://localhost:3000/health`   | `core-service` alive         |
| `http://localhost:3001/health`   | `payment-service` alive      |
| `http://localhost:3002/health`   | `notification-service` alive |
| `http://localhost:3000/api-docs` | Core Swagger UI              |
| `http://localhost:3001/api-docs` | Payment Swagger UI           |
| `http://localhost:3002/api-docs` | Notification Swagger UI      |
| `http://localhost:8025`          | Mailpit inbox                |
| `http://localhost:5173`          | React SPA                    |

`docker compose ps -a` shows the two completed migration containers and the running
services. `npm run dev` starts the three Node services with `tsx watch`.

---

## 2. Architecture

```text
Browser / SPA  ──REST──>  Core (:3000)       ──> cinema_core_db
                          │                        schemas: auth, core
                          │ service token / webhook
                          v
                       Payment (:3001)      ──> cinema_payment_db
                          │                        schema: payment
                          v
                       Notification (:3002)  ──> no tables (Mailpit in dev)
```

- Each developer runs **their own** local PostgreSQL container. Nothing in this
  setup points at a shared database.
- `cinema_core_db` and `cinema_payment_db` are separate databases with separate
  login roles. `init.sql` revokes `CONNECT` from `PUBLIC`, so `payment_app` cannot
  connect to the core database and vice versa.
- Services communicate only through the contracts in `docs/api/`; no cross-service SQL.

### Ports and databases

| Item              | Default             | Env var             |
| ----------------- | ------------------- | ------------------- |
| Core HTTP         | 3000                | `CORE_PORT`         |
| Payment HTTP      | 3001                | `PAYMENT_PORT`      |
| Notification HTTP | 3002                | `NOTIFICATION_PORT` |
| PostgreSQL        | 5432                | `POSTGRES_PORT`     |
| Mailpit SMTP      | 1025                | `MAILPIT_SMTP_PORT` |
| Mailpit UI        | 8025                | `MAILPIT_UI_PORT`   |
| Core database     | `cinema_core_db`    | `CORE_DB_NAME`      |
| Payment database  | `cinema_payment_db` | `PAYMENT_DB_NAME`   |

---

## 3. Repository layout

```text
docker-compose.yml             Local infrastructure (Postgres + Mailpit)
.env.example                   All required variables, with dev placeholders
infrastructure/postgres/
  init.sh                      Passes .env values to psql on first startup
  init.sql                     Roles, databases, extensions, access boundaries
docs/
  constraint.md                Project requirements and constraints
  database/
    core.dbml                  Core design reference
    payment.dbml               Payment design reference
    core_layout_constraints.sql  Seat layout SQL (ported into a Knex migration)
  api/
    conventions.md             Shared REST standard (auth, errors, pagination, ...)
    core-api.md                Core workflows and API reference
    payment-api.md             Payment integration and callbacks
    notification-api.md        Transactional email integration
services/
  core/    knexfile.js, migrations/, seeds/, src/*.ts, tests/, openai.yaml
  payment/ knexfile.js, migrations/, seeds/, src/*.ts, tests/, openai.yaml
  notification/                src/*.ts, tests/, openai.yaml  (no database)
apps/
  web/     React 19 + Vite SPA (customer and admin route layout)
tsconfig.json                  Strict TypeScript config for services/*/src
types/express.d.ts             Request augmentation (req.id)
eslint.config.js               ESLint 10 flat config (JS + TypeScript)
.prettierrc.json               Formatting rules
.github/workflows/ci.yml       Lint + format + typecheck + tests on pushes/PRs
```

Service `src/` is **TypeScript** and runs through `tsx`. `knexfile.js`, migrations
and seeds stay JavaScript on purpose: the Knex CLI runs them directly with no
loader, and there is little to gain from typing SQL migration files.

See the service guides for API endpoints, database ownership, and tests.
[Core](services/core/README.md) · [Payment](services/payment/README.md) ·
[Notification](services/notification/README.md)

---

## 4. npm scripts

Run from the repository root:

| Command               | What it does                                           |
| --------------------- | ------------------------------------------------------ |
| `npm ci`              | Install the locked dependency tree for all workspaces. |
| `npm run db:migrate`  | `knex migrate:latest` in Core, then Payment.           |
| `npm run db:rollback` | Roll back the last batch in both services.             |
| `npm run db:seed`     | Run Core seed files (idempotent).                      |
| `npm run dev`         | Start Core, Payment and Notification with `tsx watch`. |
| `npm run lint`        | ESLint on JS and TS source (`lint:fix` to auto-fix).   |
| `npm run format`      | Prettier write (`format:check` to verify only).        |
| `npm run typecheck`   | `tsc --noEmit` with strict mode.                       |
| `npm run check`       | Run the same quality checks as CI.                     |
| `npm test`            | Run Vitest across the repository.                      |

Workspace-level equivalents also work, e.g. `npm run db:migrate -w services/core`.
Run `npm run check` before opening a PR; CI runs exactly the same commands.

Run `npm run openapi:generate -w services/core` after changing a Core route or
Zod schema. The generator writes the complete OpenAPI 3.1 contract to
[`services/core/openai.yaml`](services/core/openai.yaml). Express serves it at
`/api-docs` and loads it at startup. CI runs `npm run openapi:check -w services/core`
to detect stale output.

For a new endpoint, bind its runtime validators and Zod response schema in
[`core-openapi-contract.ts`](services/core/scripts/core-openapi-contract.ts) and
add its summary, authorization rules, status codes and examples in
[`openapi-metadata.yaml`](services/core/scripts/openapi-metadata.yaml). Movie
operations use their [existing registry](services/core/src/modules/movies/movie.openapi.ts).

Run `npm exec -- tsx services/core/tests/movies.postgres.integration.ts` to verify
Movie Catalog against a migrated local Core database. The script rolls back
its fixtures.

---

## 5. Database rules

1. **DBML is the design reference; committed Knex migrations are the executable
   source of truth.** Nobody creates or alters tables by hand.
2. Never edit a migration that has been applied on another machine. Add a new
   timestamped migration and a matching `down()` instead.
3. Migration files must be safe to run from an empty database: `npm ci` →
   `npm run db:migrate` → `npm run db:seed` must always work.
4. Do not use cross-database foreign keys. Logical IDs are validated in the service.
5. `init.sql` runs **only on a fresh Postgres volume**. Changing DB names, role
   names or passwords requires `docker compose down -v` (this deletes local data).

### What is migrated today

| Migration                                | Content                                                     |
| ---------------------------------------- | ----------------------------------------------------------- |
| `...0001_create_schemas_and_enums`       | `auth`, `core` schemas and native enum types                |
| `...0002_create_users_and_venue`         | users, cinemas, auditoriums, seats + checks/indexes         |
| `...0003_create_seat_layout_constraints` | gist non-overlap + bounds/resize triggers                   |
| `...0004_create_auth_tables`             | accounts, roles, refresh tokens, one-time tokens            |
| `...0005_create_catalog_tables`          | genres, movies, movie_genres, movie_details + pg_trgm index |
| `...0006_create_pricing_tables`          | seat_prices, combos, combo_details                          |
| Payment `...0001_create_payment_schema`  | payments, outbox_events + partial index                     |

The Core booking migrations add showtimes, holds, bookings, seats, combos,
refunds and webhook event storage. The checkout migration keeps inactive seat
assignments for booking history and prevents duplicate active assignments.

### Demo data

`npm run db:seed` loads 2 cinemas, 3 auditoriums, 213 seats (including one couple
seat per room), 19 genres, 40 movies, 3 formats of seat prices, 2 combos, 3 upcoming
showtimes and one verified account per role. Use `db:seed:local` for the
non-destructive first-time setup.

For an existing local database, run `npm run db:seed:catalog -w services/core` to add
missing movie genres and demo movies while preserving existing bookings and catalog edits.
Run `npm run db:seed:schedule -w services/core` on local data to add four demo cinemas,
random seat layouts, and showtimes through the end of the current month in Vietnam time.

After running migrations, use `npm run db:seed:demo` for a full local demo or
`npm run db:seed:demo-sales` to add sales history to an existing demo database.
The sales seed adds completed screenings, paid bookings, sold seats, combos and refunds
for the 365 calendar days through yesterday in Vietnam time. Reruns skip existing or
overlapping screenings and fill missing dates. In the admin dashboard, select the custom
range printed as `from` and `to` to view the full period.
Both commands require a local Core database. Sales are synthetic Core records for
reporting and do not initiate payments or send email.

| Role     | Email                                        | Password                          | Scope          |
| -------- | -------------------------------------------- | --------------------------------- | -------------- |
| Admin    | `admin@cinema.local` (or `SEED_ADMIN_EMAIL`) | `SEED_ADMIN_PASSWORD` from `.env` | Whole system   |
| Manager  | `manager@cinema.local`                       | `SEED_DEMO_PASSWORD` from `.env`  | Cinema Central |
| Staff    | `staff@cinema.local`                         | `SEED_DEMO_PASSWORD` from `.env`  | Cinema Central |
| Customer | `customer@cinema.local`                      | `SEED_DEMO_PASSWORD` from `.env`  | Own data       |

`SEED_DEMO_PASSWORD` falls back to `SEED_ADMIN_PASSWORD`. Password hashes are bcrypt;
change the dev passwords in `.env` if you share your screen or deploy this stack.

### Authentication quick check

```bash
curl -s -c /tmp/cookies -X POST http://localhost:3000/api/v1/auth/login \
  -H 'Content-Type: application/json' \
  -d '{"email":"admin@cinema.local","password":"Admin@123456"}'
```

Use `data.accessToken` as `Authorization: Bearer <token>` on write endpoints. The
refresh token is an HttpOnly cookie; `/auth/refresh` and `/auth/logout` also need
`-H 'Origin: http://localhost:5173'` (a `CORS_ORIGIN` value). In the SPA, create a
customer account at `/register`, open the verification link, then continue at
`/login`. Use `/verify-email` to request another link. With `MAIL_DRIVER=mock`,
the Core terminal prints the local verification link. With Mailpit SMTP, open
the message in the inbox at `http://localhost:8025`.
Full rules: [core-api.md §9](./docs/api/core-api.md#9-authentication--authorization).

Pending registrations expire 15 minutes after account creation. Resending a link
does not extend that deadline. Expired pending accounts are removed at Core startup
and every 60 seconds (up to 100 per pass); a new registration also reclaims an
expired email immediately. Verified accounts are never removed by this cleanup.
Run the new Core migration before restarting Core; do not re-seed an existing DB.
For a local PostgreSQL smoke test, run:

```sh
npx tsx services/core/tests/auth.pending.postgres.integration.ts
```

The script rolls back its fixtures and requires a migrated local development DB.

### Customer showtimes and tickets

Run `npm run db:migrate` before starting the updated Core service. Visit `/showtimes`
for public showtimes and `/booking/<showtime UUID>` to hold or release seats. The
standard seed includes three bookable showtimes starting tomorrow in Vietnam time.
When those have passed, schedule new showtimes through Core.

Open `/lookup` and enter the booking code, email and phone saved at checkout.
This lookup is public. Signed-in users can view their history at `/account/bookings`.
Bookings created without a contact phone remain accessible through the account
or the original guest session. The result route `/booking/result?bookingId=<UUID>`
reads the owned booking from Core and works after reload. A Core-confirmed
paid ticket displays a text QR up to the scheduled end. The explicitly labeled
preview is available at `/booking/result?preview=1`.

Run `npm exec -- tsx services/core/tests/customer-bookings.postgres.integration.ts`
against a migrated local Core database for the lookup, cancellation and seat hold
regressions. The script creates and cleans up its own fixtures.

See [Customer API](./docs/api/customer-api.md) for the endpoints and status of the
customer UI integration with checkout. The [Payment API](./docs/api/payment-api.md)
describes the local simulator and AP Bank modes.

---

## 6. Implementing a CRUD module

1. Read [conventions.md](./docs/api/conventions.md) and your module section in
   [core-api.md](./docs/api/core-api.md).
2. Add Zod schemas for path/query/body, derive DTO types with `z.infer`, and reuse
   the schemas for OpenAPI via `zod-to-openapi` — one source of truth for runtime
   validation, TypeScript types and documentation.
3. Add a router under `services/core/src/routes/`, mount it in
   `services/core/src/app.ts` under `/api/v1`, and use the existing helpers:
   - `ok` / `created` / `noContent` from `src/http/responses.ts`
   - `ApiError` / `errorHandler` from `src/http/errors.ts`
   - `authorize`, `scopeToCinema`, `verifyResourceOwnership` from
     `src/middleware/auth.ts`, after the `authenticate` handler the router receives
     from `app.ts` (see `cinema.router.ts` for the pattern; permissions live in
     `src/modules/auth/permissions.ts`)
   - `db` from `src/db.ts` (Knex, parameterized queries, allowlisted sort columns)
4. Add Supertest integration tests in `services/core/tests/` with at least one
   success and one error case per endpoint.
5. Run `npm run check`, then update `core-api.md` in the same PR if the contract
   changes (team agreement required for shared conventions).

---

## 7. Quality gates and CI

`.github/workflows/ci.yml` runs on every push to `main` and on every pull request:

1. `npm ci` (locked dependencies, `node-version: 22`)
2. `npm run lint` — ESLint 10 flat config with `typescript-eslint`; unused
   parameters prefixed `_` are allowed for middleware interfaces.
3. `npm run format:check` — Prettier; run `npm run format` to fix failures.
4. TypeScript checks for the Node services and the React workspace.
5. Vitest, AP Bank and Payment tests, and `npm audit`.
6. PostgreSQL integration tests and Core coverage on Docker Compose, followed by
   five Chromium E2E flows with simulated payments and Mailpit.

GitHub Actions uploads the coverage and Playwright reports as `test-reports`.
See [testing instructions](./docs/testing.md) for local commands and coverage.

---

## 8. Status of the work

| Area                                   | Status                                         |
| -------------------------------------- | ---------------------------------------------- |
| Docker Compose + DB bootstrap          | Done                                           |
| Core foundation migrations + seeds     | Done                                           |
| Core CRUD contracts                    | Done                                           |
| Authentication / authorization (Core)  | Done (JWT, rotating refresh, RBAC, scope)      |
| TypeScript source + strict typecheck   | Done                                           |
| ESLint + Prettier + GitHub Actions CI  | Done                                           |
| Showtime / Booking / Payment DBML      | `[ONWORKING WITH THE .dbml, NEED UPDATE SOON]` |
| Payment and Notification API contracts | Draft                                          |
| Shared staging deployment / CD         | Later                                          |

---

## 9. Troubleshooting

| Symptom                                                 | Fix                                                                                                 |
| ------------------------------------------------------- | --------------------------------------------------------------------------------------------------- |
| `Missing CORE_DB_HOST...`                               | Copy `.env.example` to `.env` and fill in the values.                                               |
| `permission denied for database ...`                    | You are using the wrong role/database pair; each service must use its own `*_DB_*` variables.       |
| Init SQL changes have no effect                         | Init scripts run once. `docker compose down -v`, then `docker compose up -d` (destroys local data). |
| `knex_migrations` already exists but tables are missing | Run `npm run db:rollback`, then `npm run db:migrate` again.                                         |
| `docker compose` cannot connect to the daemon           | Start Docker Desktop / the Docker service and re-run.                                               |
| Seat insert rejected by `ex_seats_no_overlap`           | A couple seat occupies two columns; `colNo + 1` must be free.                                       |
| `npm run typecheck` fails in `app.ts`                   | Check the Express 5 handler types; handlers must not return `Response` from async callbacks.        |
| `npm run format:check` fails                            | Run `npm run format`, then commit the changes.                                                      |
| `npm run lint` fails on `_req` / `_res`                 | Only deliberately unused parameters may use the `_` prefix; remove others.                          |
| `Invalid core-service configuration: JWT_ACCESS_SECRET` | Your `.env` predates auth: copy the auth block from `.env.example` (secret must be ≥ 32 bytes).     |
| `403 FORBIDDEN` from `/auth/refresh` or `/auth/logout`  | Send an `Origin` header that is listed in `CORS_ORIGIN` (CSRF protection).                          |
| `401 TOKEN_REVOKED` after refreshing in two tabs        | Each refresh token is single use; reuse revokes the login. Refresh from one place and log in again. |

## Admin portal

Start the services and web app using the [quick start](#1-quick-start), then
open `http://localhost:5173/admin`. Sign in with a seeded admin, manager or staff
account. The portal uses the Core API and respects the account's assigned cinema.
Set `VITE_CORE_API_URL` in `apps/web/.env.local` if Core uses a different
address from the default `http://localhost:3000/api/v1`.

See [Admin integration](ADMIN_INTEGRATION.md) for the local walkthrough and the
[admin API mapping](docs/api/admin-api.md) for connected and pending screens.

## Transactional Notification service

Core now queues account, payment, ticket, cancellation and refund emails in its
own durable outbox; Notification owns templates, QR generation and provider access.
Run Core migrations before starting the new dispatcher. Notification never reads
Core SQL. See services/notification/README.md and docs/api/notification-api.md.
Compose uses Mailpit; npm run dev:bank starts Core, Notification and the SPA with
hosted Payment. Provider credentials are never frontend variables. Gmail SMTP
requires a host that permits SMTP; Render Free supports the Gmail HTTPS adapter.
