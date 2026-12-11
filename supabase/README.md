# AP Bank and AbsoluteCinema Payment Service

This folder contains the current implementation work. AP Bank and Payment Service
own separate private schemas and communicate through the scoped bank API.

## Current status

The source has been copied from the development workspace. The new hosted bank
migration and Payment Edge Functions have not yet been deployed. Core/frontend
integration was developed against commit `405fd16abcb2e55127d2c69ad08f6a5e9c8bade3`.
The checkout branch uses that revision; the latest group `main` is preserved locally
and contains overlapping changes that still need integration before merging.

## Local dependencies and checks

```powershell
npm ci
npm --prefix supabase/ap-bank ci
npm --prefix supabase/payment-service ci
npm test
npm run test:bank
npm run test:payments
npm run typecheck
npm run build -w apps/web
```

Bank source and migrations are in `ap-bank/`. Payment source, migrations, Edge
entrypoints and integration tests are in `payment-service/`. Core integration is
in `services/core/`, and the cinema checkout UI is in `apps/web/`.

Secrets, local credentials, dependencies and generated bundles were deliberately
excluded. Configure local environment files separately; never commit credentials.

The cinema deployment can use the [standalone Payment service](../services/payment/README.md) with its own PostgreSQL database. The [Payment API guide](../docs/api/payment-api.md) describes that integration and local simulator mode.
