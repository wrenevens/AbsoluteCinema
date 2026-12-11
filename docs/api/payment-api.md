# Payment Service API

[OpenAPI 3.1](../../services/payment/openai.yaml) describes the HTTP requests and responses. For settings, database ownership and migration rules, see the [Payment README](../../services/payment/README.md).

## AP Bank mode

The cinema SPA calls Core for checkout, payment and cancellation. Core calls Payment with a scoped Ed25519 service token. Payment owns its PostgreSQL database and talks to the AP Bank mock over its merchant API. Amounts are integer VND.

| Method | Path under `/api/v1` | Purpose |
|---|---|---|
| POST | `/payments` | Create or replay an idempotent payment using a UUID `Idempotency-Key`. |
| GET | `/payments/{id}` | Read payment status. |
| POST | `/payments/{id}/sync` | Reconcile the current Bank outcome. |
| POST | `/payments/{id}/cancel` | Request cancellation at the Bank. |
| POST | `/payments/{id}/refunds` | Queue or replay a refund using a UUID `Idempotency-Key`. |
| GET | `/refunds/{id}` | Read refund status. |

`POST /bookings/{bookingId}/payment` on Core starts the payment. The SPA reads `GET /bookings/{bookingId}` for the payment state and presents the payment QR once Bank confirms the checkout is open. Approved and settled bookings return a separate ticket QR. `reconciling` means Core is waiting for a final outcome, and seats stay reserved until that outcome is known.

Payment queues `PaymentSucceeded`, `PaymentExpired`, `PaymentCancelled` and `RefundSucceeded` for `POST /api/v1/webhooks/payment-provider` on Core. It signs `timestamp.eventId.rawBody` with HMAC-SHA256. Core checks the signature, timestamp and payment binding, and records the event ID in the same transaction as its booking update. Core also polls Payment to reconcile missed callbacks.

## Simulator and older orders

Compose starts Core and Payment in `simulated` mode. Internal requests use `X-Service-Key` and `PUT /api/v1/internal/simulated-payments/{bookingId}` for capture or `PUT /api/v1/internal/simulated-payments/{bookingId}/refund` for a refund.

When switching Core to AP Bank, preserve the original simulated transactions. Core sends refunds for bookings without an AP Bank binding to `PAYMENT_INTERNAL_URL` with the legacy `SERVICE_API_KEY`. If those transactions share the deployed Payment database, set `PAY_ENABLE_LEGACY_REFUNDS=true` on Payment and provide the same key to enable its legacy refund route. The simulator can refund only a capture recorded for that booking.
