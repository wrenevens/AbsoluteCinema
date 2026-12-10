# AbsoluteCinema Payment Service — Render

Node.js 22 service with its own PostgreSQL database. Core calls this service over
HTTPS; this service calls AP Bank's merchant API over HTTPS. Bank credentials,
bank balances and bank ledger tables remain in the bank's Supabase deployment.
There is no Payment Edge Function, Supabase JWT dependency, Vault or pg_cron job.

## Deploy

Use the repository-root `render.yaml` as a Render Blueprint, selecting the branch
that contains this migration. It defines one **Free Web Service** and one **Free
Postgres** database. The web root is `services/payment`, build is
`npm ci --omit=dev --workspaces=false`, start is `node src/server.mjs`, and health check is `/health`.
Migrations run transactionally at startup, before the server listens on
`0.0.0.0:$PORT`. This works without paid pre-deploy commands, shell access or a
separate paid worker. A standalone `package-lock.json` supports isolated builds.

Enter the `PAY_*` values from `.env.example` in Render. The Blueprint wires the
internal `DATABASE_URL` automatically. Use a merchant-scoped **AP Bank integration
key**, not a Supabase service-role key. `PAY_CORE_JWKS` contains Core's public
Ed25519 verification keys; Core retains its private signing key. Use the same
webhook secret on both services. Provide the deployed bank frontend and Core
callback URLs. No credentials belong in Git or a frontend environment variable.

If Core is not deployed yet, explicitly set `PAY_CORE_DELIVERY_ENABLED=false`
and omit `PAY_CORE_WEBHOOK_URL`. Bank processing and authenticated APIs still
work, while durable callback events remain queued and unclaimed. Configure the
real Core HTTPS callback URL and matching webhook secret, then set the flag to
`true` to resume delivery. The default is `true` and requires the callback URL;
a typo never silently disables delivery. Core still needs its private signing
key, and Payment still requires the matching public JWKS and webhook secret.

In Core's environment set:

```dotenv
PAYMENT_MODE=ap-bank
PAYMENT_API_URL=https://YOUR-PAYMENT-SERVICE.onrender.com/api/v1
PAYMENT_SERVICE_PRIVATE_JWK=YOUR-CORE-PRIVATE-ED25519-JWK
PAYMENT_WEBHOOK_SECRET=SAME-SECRET-AS-PAY_CORE_WEBHOOK_SECRET
```

Core's existing asynchronous client, guest ownership and event verification
contract are preserved. The service doesn't accept Core customer JWTs or bank
user JWTs as service credentials. The older simulator router is retained only
for existing local integration tests; the production server never mounts it.

## Free-tier behavior

Render's free web service sleeps after 15 minutes without inbound traffic, and
may restart at any time. Its timer is **not an always-running worker**. Jobs,
operation IDs, deadlines, outbox events and retry state are stored in Postgres.
The scheduler resumes them when the process wakes. Core's pending-payment
reconciliation makes legitimate API requests and reuses stable operation IDs
after timeouts. Core should keep polling an uncertain outcome, including a cold
start that can take about a minute, rather than declaring a charge failed.

While awake, a non-overlapping worker processes a bounded batch every five
seconds. `POST /api/v1/internal/jobs/run` with `X-Worker-Key` can request a pass
when another backend needs to resume queued work. It is disabled unless
`PAY_WORKER_SECRET` is configured. A health check alone never posts a payment.
Queued webhook delivery can remain delayed while a free service sleeps.

Render permits only one active free PostgreSQL database per workspace. Check
whether Core already occupies that slot before creating this dedicated database.
Do not silently upgrade resources or point this service at the bank database.
Free Postgres expires after **30 days** and has no managed backups. Plan exports
around the school demonstration date. See [Render free instances](https://render.com/docs/free)
and [deployment commands](https://render.com/docs/deploys).

## Existing data and cutover

No live data is moved or deleted automatically. If the Supabase Payment tables
were never deployed, start with the empty Render database. If they contain data:

1. Pause new payment requests and stop the old Payment worker to take a stable
   snapshot. Keep AP Bank running.
2. Run `npm run db:export -- /secure/path/payment.json` with
   `PAY_DATA_SOURCE_DATABASE_URL` set to the old Payment database connection.
   The exporter reads only the explicit `pay_*` Payment tables. It does not read
   bank/Auth/Core tables or export bank integration credentials.
3. Unset that source override, set `DATABASE_URL` to the new Render database and
   run `npm run db:import -- /secure/path/payment.json`. Import requires an empty
   destination, checks the snapshot, and restores all rows in one transaction.
   Stable payment/provider/event IDs survive; abandoned process leases are reset.
4. Configure `PAY_BANK_KEY` in Render, change Core's `PAYMENT_API_URL`, then resume
   checkout. Verify a payment, its booking confirmation and a refund before
   retiring the old deployment. Retain the old data until verification is done.

The same export/import tools can back up and restore Render Payment records.
Exports contain financial records: store them outside Git. Because the Blueprint
disables public database access, a local export needs temporary authorization
for your exact client IP or another approved private-network execution path.
The import never overwrites a populated database, and neither tool deletes data.

## Local checks

From this directory, run `npm ci --workspaces=false` and `npm test --workspaces=false`.
The tests use two distinct embedded PostgreSQL databases for Bank and Payment,
the bank's production SQL, real payment state transitions and an actual Node
HTTP listener. They also exercise migration privileges, leases, refunds, HMAC,
snapshot restoration and restart behavior. Hosted network/database behavior
still needs a Render deployment smoke test.

For a local service, copy `.env.example` to `.env`, set `NODE_ENV=development`,
`PAY_LOCAL=true` and the appropriate PostgreSQL/HTTP endpoints, then `npm start`.
SQL migrations are forward-only and checksummed. The service does not require
superuser, role-creation or extension-installation privileges.
