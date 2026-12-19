# Notification Service

Standalone TypeScript/Express transactional email API. Nodemailer composes and
sends messages, qrcode generates PNGs, and Zod defines the generated OpenAPI.
Core calls this service over HTTP; Notification never reads Core, Payment or Bank SQL.
Notification owns no database: Core owns the durable outgoing-email outbox.

Hosted API: https://absolutecinema-notification.onrender.com
Swagger: https://absolutecinema-notification.onrender.com/api-docs/
The initial deployment uses `EMAIL_PROVIDER=disabled` until Gmail is configured.

## API

POST /api/v1/notifications/email requires X-Service-Key. The body contains eventId,
type, to, expiresAt and template-specific data. Unknown fields are rejected.
200/accepted means the provider accepted the message, not inbox delivery.
The previous ticket-only body remains compatible and returns sent.
Health and readiness are /health and /ready; Swagger is /api-docs/ and the JSON
specification is /api-docs/openapi.json. There are no internal worker endpoints.

Types: email_verification, password_reset, payment_requested, ticket_issued,
payment_expired, booking_cancelled, refund_requested, refund_completed,
refund_attention. Payment confirmation and ticket issuance share one email.
Vietnamese templates format VND and Asia/Ho_Chi_Minh times. Payment QR and ticket
QR are distinct; HTML is escaped and links must match configured origins.

## Providers

- smtp: Nodemailer SMTP. Compose uses Mailpit at http://localhost:8025.
- gmail_api: Nodemailer builds MIME and the Gmail HTTPS API sends it. Requires
  GMAIL_USER, GMAIL_CLIENT_ID, GMAIL_CLIENT_SECRET and GMAIL_REFRESH_TOKEN with
  gmail.send permission. This works around Render Free's blocked SMTP ports.
- disabled: bootstrapping only. Health reports deliveryConfigured=false and valid
  email requests return 503 EMAIL_NOT_CONFIGURED. No message is reported accepted.
  Core keeps those requests retryable without consuming its failure limit.

Gmail SMTP: set SMTP_HOST=smtp.gmail.com, SMTP_PORT=465, SMTP_SECURE=true,
SMTP_USER to the sender address and SMTP_PASSWORD to its Gmail App Password.
Use the sender address for MAIL_FROM. SMTP on Render requires a paid instance;
Free blocks ports 465/587. Never disable TLS to work around that restriction.
No Gmail credentials are included in this repository or required for local Mailpit.

## Configuration

NOTIFICATION_API_KEY is a dedicated >=32-character shared key on Core and Notification.
It is never a VITE variable. Use environment-specific keys.
PORT is supported on Render; NOTIFICATION_PORT defaults to 3002 locally.
NOTIFICATION_LINK_ORIGINS lists frontend URL origins allowed for auth links;
NOTIFICATION_PAYMENT_ORIGINS defaults to https://ap-bank.vercel.app.
Production SMTP requires implicit TLS or STARTTLS. Provider secrets stay here.
The service logs request IDs but redacts authorization, API keys and message bodies.

## Durable delivery

A new Core Knex migration adds core.notification_outbox and transactionally queues
booking/payment/refund messages through triggers. Auth tokens and encrypted email
links are inserted in the same transaction. AES-GCM uses a purpose-derived key from
NOTIFICATION_OUTBOX_SECRET (a local fallback derives from JWT_ACCESS_SECRET).
Set a dedicated stable secret in production; changing it needs a queue-key migration.

Core claims one row at a time with a lease, commits before HTTP, and dispatches up
to ten per pass. Retries back off and stop after eight failures. Unconfigured mail
is deferred without exhausting attempts. Expired/replaced auth tokens, completed
payment requests, cancelled tickets and superseded refund-pending emails are skipped.
Auth payloads are cleared after acceptance, expiry, cancellation or permanent failure.
Sent means provider acceptance. At-least-once delivery can duplicate an email after
an ambiguous provider/HTTP failure; stable Message-ID is not an exactly-once guarantee.
Core remains authoritative for auth tokens, ticket validity and money movement.
No public resend endpoint or automatic replay of permanently failed emails is included.

## Run and verify

From the repository root:

```sh
npm run dev -w services/notification
npm run openapi:generate -w services/notification
npm run openapi:check -w services/notification
npm run test:coverage -w services/notification
```

Use npm run dev:bank for local Core, Notification and SPA with hosted Payment.
Run Core migrations before starting the new Core dispatcher. Do not run the legacy
processTicketEmails dispatcher alongside it. Existing sent ticket markers remain;
only eligible unsent tickets are backfilled on migration.

Build on Render from the repository root:

npm ci --include=dev && NODE_ENV=test npm run check && NODE_ENV=test npm run test:coverage -w services/notification && npm run openapi:check -w services/notification

Start: npm run start -w services/notification. The test-only environment assignment
does not change the production startup environment. No separate worker or database
is needed for Notification. Render Free may sleep; Core's durable outbox retries.

The Notification entry in root render.yaml documents the deployment configuration.
Create this service separately when Payment already exists; do not reapply the
entire blueprint over an existing Payment service. Enable a real provider and
update allowed frontend origins when the SPA moves to its hosted URL.
