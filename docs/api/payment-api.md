# Payment Service API v1

Implementation: TypeScript, Express 5, Knex 3/pg and Zod 4.
Hosting: standalone Node.js on Render, using a dedicated Render PostgreSQL database.
Base: `https://<payment-service>.onrender.com/api/v1`.

AP Bank remains an external HTTP provider. Payment never queries the bank's
Supabase tables, and Core never queries Payment tables.

| Method | Path | Required service scope | Result |
|---|---|---|---|
| POST | `/payments` | `payments:create` | Create/replay a fixed-amount checkout; `Idempotency-Key` UUID required. |
| GET | `/payments/:id` | `payments:read` | Read stored status and QR details. |
| POST | `/payments/:id/sync` | `payments:write` | Request a bounded provider refresh. |
| POST | `/payments/:id/cancel` | `payments:write` | Request cancellation; a completed transfer stays successful. |
| POST | `/payments/:id/refunds` | `refunds:create` | Queue a partial/full refund; `Idempotency-Key` UUID required. |
| GET | `/refunds/:id` | `payments:read` | Read refund progress. |
| POST | `/internal/jobs/run` | `X-Worker-Key` | Optional authenticated background pass, returns `202`. |
| GET | `/health` (outside `/api/v1`) | Public | Process health; no financial mutations. |
| GET | `/ready` (outside `/api/v1`) | Public | PostgreSQL readiness, `200`/`503`. |

Core signs Ed25519 service JWTs with issuer `core-service`, subject
`absolute-cinema-core`, audience `payment-service`, `iat`, `exp`, UUID `jti`, key
ID and the required scope array. Maximum lifetime is 60 seconds. Customer/guest
ownership is checked by Core before it calls Payment. No bank login credentials
are forwarded to Payment.

Create body:

```json
{"bookingId":"UUID","amount":120000,"currency":"VND","description":"Cinema booking","expiresAt":"2026-12-10T10:05:00.000Z"}
```

Refund body: `{"amount":30000,"reason":"Customer cancellation"}`. Money is
integer VND, 1 through 2147483647. Reusing an idempotency key with different
parameters returns `409`. Repeating a matching request returns the same record.
Responses follow the common `success/data/meta` or `success/error/meta` envelope.
`201` creation and `202` refund acceptance do not mean the bank has moved money.

Payment states: `pending → succeeded | expired | cancelled`. A declined payer
attempt leaves the checkout open until its deadline. Refund states are
`pending → succeeded`; insufficient merchant funds or provider outages remain
retryable. Payment success and booking fulfillment are separate facts.

QR details contain the bank reference and an AP Bank URL. The payer logs into AP
Bank to review and approve. The worker uses merchant API commands `create_checkout`,
`payment_status`, `submit_payment`, `cancel_payment`, `refund_payment` and
`refund_status`. These commands must already be installed in the bank's
versioned integration contract. A browser return URL is never proof of payment.

Payment emits `PaymentSucceeded`, `PaymentExpired`, `PaymentCancelled` and
`RefundSucceeded` to Core's `/api/v1/webhooks/payment-provider` through a durable
outbox. Headers are `X-Webhook-Timestamp`, `X-Webhook-Event-Id`, and
`X-Webhook-Signature: v1=<hex HMAC-SHA256>` over the UTF-8 bytes of
`timestamp.eventId.rawBody`. Delivery retries keep event IDs and sign a fresh
timestamp; Core transactionally deduplicates effects. Outgoing callbacks use
preconfigured destinations and do not follow redirects.

Render cold starts may exceed Core's HTTP timeout. Timeouts are uncertain
outcomes: retry/reconcile using the same references. Financial operations and
webhook effects are idempotent; delivery is at least once. Jobs survive process
termination, but a free Render service does not execute them while asleep.


OpenAPI 3.1 is generated from the runtime Zod schemas and served at `/api-docs/`
and `/api-docs/openapi.json`. Valid service JWTs lacking the required scope return
403; invalid JWTs return 401. Unknown body fields return 422. Global API limiting
returns 429. The body limit is 16 KiB. `X-Request-ID` and `X-Correlation-ID` are
validated and propagated. Browser origins must be listed in `CORS_ORIGIN`.

Core is currently not hosted: `PAY_CORE_DELIVERY_ENABLED=false` leaves callback
events queued. Enable delivery after configuring the real Core callback URL.
