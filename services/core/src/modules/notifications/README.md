# Core Notification outbox

Owns `core.notification_outbox`. Auth writes encrypted links in the account/token
transaction; Core database triggers queue booking, payment and refund snapshots.
The Core timer calls `processNotifications`; this module has no HTTP endpoints.
It calls the standalone Notification API using `NOTIFICATION_INTERNAL_URL` and
`NOTIFICATION_API_KEY`. It never connects to another service's database.

Apply `20261212150001_notification_outbox.js` before deploying the new Core worker.
Configure a stable `NOTIFICATION_OUTBOX_SECRET` in production. Do not rotate it
without migrating still-encrypted auth messages. Never run the legacy ticket
dispatcher alongside this worker.

Claims use `FOR UPDATE SKIP LOCKED` and a 60-second lease; HTTP runs outside the
transaction with a 30-second timeout. Claims are sequential, ten per pass.
Expired and superseded events are discarded. Accepted/terminal auth payloads are
scrubbed. Provider-not-configured responses defer without consuming attempts;
other transient errors retry with backoff, up to eight failures.

Delivery is at least once. Provider acceptance does not prove inbox delivery.
An ambiguous crash or HTTP timeout may duplicate an email; the stable Message-ID
does not provide exactly-once delivery. Ticket validity and financial state remain
Core/Payment/Bank responsibilities.

Tests: `npx vitest run services/core/tests/notification-outbox.test.mjs`.
See the Notification service README and test report for API and provider tests.
