# Core service

Core is the Express API for accounts, cinema and movie catalogs, showtimes,
seat inventory, bookings, check-in, and reporting. It owns the PostgreSQL
`core` and `auth` schemas. Payment and Notification are separate HTTP services.

## API and operations

- Business routes use `/api/v1`. `GET /health` reports process health,
  `GET /ready` checks PostgreSQL, and `/api-docs/` serves Swagger UI.
- The [generated OpenAPI 3.1 contract](openai.yaml) combines runtime Zod schemas
  with [operation metadata](scripts/openapi-metadata.yaml). See the
  [Core API guide](../../docs/api/core-api.md) for workflows and examples.
- [Knex migrations](migrations/) define the database. The
  [Core ERD](../../docs/database/core.dbml) documents its tables and relationships.
- Use the [local setup](../../README.md#1-quick-start) for environment variables,
  Compose, migrations, and demo data.

## Modules

| Area         | Modules                                                                                                                                                                                                                                                                                                    |
| ------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Identity     | [Auth](src/modules/auth/README.md), [users](src/modules/users/README.md)                                                                                                                                                                                                                                   |
| Catalog      | [Cinemas](src/modules/cinemas/README.md), [auditoriums](src/modules/auditoriums/README.md), [seats](src/modules/seats/README.md), [genres](src/modules/genres/README.md), [movies](src/modules/movies/README.md), [seat prices](src/modules/seat-prices/README.md), [combos](src/modules/combos/README.md) |
| Operations   | [Showtimes](src/modules/showtimes/README.md), [bookings](src/modules/bookings/README.md), [tickets](src/modules/tickets/README.md), [reports](src/modules/reports/README.md)                                                                                                                               |
| Integrations | [Notification outbox](src/modules/notifications/README.md), [chat](src/modules/chat/README.md)                                                                                                                                                                                                             |

## Verify

Run these commands from the repository root.

```sh
npm run openapi:generate -w services/core
npm run openapi:check -w services/core
npm exec -- vitest run services/core/tests
```

The contract tests check Express route coverage, required path parameters,
and schema references. See the [testing guide](../../docs/testing.md) for
the PostgreSQL integration option and Playwright setup.
