# Local Core and frontend with hosted Payment

Run `npm run dev:bank` from the repository root. This starts Core at
http://localhost:3000 and the cinema frontend at http://localhost:5173.
Payment remains at https://absolutecinema-payments.onrender.com/api/v1.

Set PAYMENT_MODE=ap-bank, PAYMENT_API_URL, PAYMENT_SERVICE_PRIVATE_JWK and
PAYMENT_WEBHOOK_SECRET in the ignored root .env. Configure the matching public
key in Payment PAY_CORE_JWKS. Never put those secrets in VITE variables.
The ignored apps/web/.env.local selects VITE_CORE_API_URL=http://localhost:3000/api/v1.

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

Local SMTP is not configured. Auth mail uses the existing development log driver;
ticket-email delivery remains deferred until Notification/SMTP is running.
The final integration changes were not tested, as requested.
