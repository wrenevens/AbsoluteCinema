# Payment Service API — Draft Contract

| Property | Value |
|---|---|
| Service | Payment (`@cinema/payment`) |
| Base URL | `http://localhost:3001/api/v1` |
| Status | `[ONWORKING WITH THE .dbml, NEED UPDATE SOON]` |
| Prerequisite | [conventions.md](./conventions.md) |
| Schema reference | [payment.dbml](../database/payment.dbml) |

The database schema is installed by
`services/payment/migrations/20261130120001_create_payment_schema.js`, but the
HTTP contract below is **not frozen**. Do not treat it as final until the booking
and payment state machines are agreed.

---

## 1. Owned data

| Table | Purpose |
|---|---|
| `payment.payments` | One payment attempt per logical booking id (`booking_id`). |
| `payment.outbox_events` | Transactional outbox; `id` is the webhook event id. |

Booking identifiers are logical UUID references to `cinema_core_db.core.bookings.id`.
**There is no cross-database foreign key and Payment must never query Core's DB.**

## 2. Planned endpoints (unfrozen)

| Method | Path | Access | Notes |
|---|---|---|---|
| POST | `/payments` | Service token or customer | Requires `Idempotency-Key`; creates a pending payment. |
| GET | `/payments/:paymentId` | Service token | Returns status only. |
| POST | `/webhooks/payment-provider` | HMAC signature | Provider callback; verifies timestamp, event id and raw-body signature. |

Money is an integer amount in VND. Success/error envelopes and status codes follow
conventions §4. Domain codes reserved for later: `PAYMENT_FAILED`,
`IDEMPOTENCY_CONFLICT`, `PAYMENT_ALREADY_CAPTURED`.

## 3. Outbox → Core webhook (shape only)

```json
{
  "eventId": "00000000-0000-4000-8000-000000000100",
  "eventType": "PaymentSucceeded",
  "occurredAt": "2026-11-30T10:00:00Z",
  "source": "payment-service",
  "correlationId": "booking-flow-001",
  "data": {
    "paymentId": "00000000-0000-4000-8000-000000000101",
    "bookingId": "00000000-0000-4000-8000-000000000102",
    "amount": 170000,
    "currency": "VND"
  }
}
```

Core records the event id in `core.webhook_events` (table deferred with the booking
migration) using `INSERT ... ON CONFLICT DO NOTHING` for replay protection.

## 4. Blocking decisions before freeze

- Payment state transitions and refund policy.
- Provider simulation rules (deterministic success/failure for demo).
- Idempotency key retention period.
- Exact HMAC canonical payload and header names.
- Whether guests can create payments without a Core account.

## Implemented simulator

Core calls the internal, API-key-authenticated
`PUT /api/v1/internal/simulated-payments/:bookingId` with `{amount, expiresAt}`,
then `PUT /api/v1/internal/simulated-payments/:bookingId/refund` with `{amount}`
when a refund is requested. The simulator stores a single capture and a single
refund per booking. Repeating a matching request is idempotent. Core queues
refunds before calling Payment and retries transient failures. This path uses
synchronous confirmation and does not use the planned HMAC webhook or service JWT.
