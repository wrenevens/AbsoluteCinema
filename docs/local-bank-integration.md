# Local Core and frontend with hosted Payment

Run `npm run dev:bank` from the repository root. This starts Core at
http://localhost:3000 and the cinema frontend at http://localhost:5173.
Payment remains at https://absolutecinema-payments.onrender.com/api/v1.

Set PAYMENT_MODE=ap-bank, PAYMENT_API_URL, PAYMENT_SERVICE_PRIVATE_JWK and
PAYMENT_WEBHOOK_SECRET in the ignored root .env. Configure the matching public
key in Payment PAY_CORE_JWKS. Never put those secrets in VITE variables.
The ignored apps/web/.env.local selects VITE_CORE_API_URL=http://localhost:3000/api/v1.

## Docker Compose

Core reads `PAYMENT_MODE` from the root `.env`; use `ap-bank` for the hosted
Payment service. Supply all three `PAYMENT_API_URL`, `PAYMENT_SERVICE_PRIVATE_JWK`
and `PAYMENT_WEBHOOK_SECRET` values in that file. The signing key must match the
public key registered in Payment. Copy the JSON JWK as a single line; never commit it.
The URL is `https://absolutecinema-payments.onrender.com/api/v1`.

After pulling and updating `.env`, recreate Core so its environment is refreshed:

```sh
docker compose up -d --build --force-recreate core
```

Do not remove database volumes. Existing bookings are not migrated to a different
payment method; create a new booking to verify the QR flow. Its response should
report `paymentMethod: "ap-bank"`. Missing AP Bank credentials cause startup to
fail rather than silently falling back to simulation.

With `PAYMENT_MODE=simulated` (or no mode configured), Core intentionally uses
the local simulator. The local Payment container remains a demo dependency;
Core in AP Bank mode calls the configured hosted Payment API. CI explicitly sets
`PAYMENT_MODE=simulated`, so its credential-free payment tests remain available.

Core owns its local PostgreSQL database. Payment and Bank databases remain separate.
Callback delivery stays paused while Core is localhost; Core reconciles through
Payment polling. The payment worker runs automatically and needs no internal route.

The Payment client retries one rejected token when the configured HTTPS peer
reports a clock difference of at most five minutes. It keeps the original request
body and idempotency key, and still signs tokens with a maximum 60-second lifetime.
Payment JWT validation is unchanged.

Local setup in this workspace has PostgreSQL 17.12 and seeded Core demo data.
The database listens only on 127.0.0.1:5432. Start/stop it with work/local-postgres/
pgsql/bin/pg_ctl.exe and its work/local-postgres/data directory in the parent workspace.

Compose uses local Notification with Mailpit by default. To use hosted
Notification, set `NOTIFICATION_INTERNAL_URL` to its HTTPS base URL and
`NOTIFICATION_API_KEY` to the key configured for that service. Recreate Core
with the command above to apply the settings.
