# Notification API

Generated OpenAPI: services/notification/openai.yaml; Swagger: /api-docs/.
Hosted base: https://absolutecinema-notification.onrender.com (Gmail setup pending).
Core sends POST /api/v1/notifications/email with X-Service-Key and a typed body:

```json
{
  "eventId": "f45d8419-1230-46ef-90ef-5ce55a25b735",
  "type": "email_verification",
  "to": "customer@example.test",
  "expiresAt": "2041-01-01T00:15:00.000Z",
  "data": { "link": "http://localhost:5173/verify-email?token=example" }
}
```

The supported types are email_verification, password_reset, payment_requested,
ticket_issued, payment_expired, booking_cancelled, refund_requested,
refund_completed and refund_attention. The discriminated Zod schema documents
required fields per type. Business emails carry a booking snapshot, integer VND,
seat coordinates and Vietnam showtime dates. Ticket issuance combines payment
confirmation with the valid ticket QR; payment requests carry the Bank URL/QR.
Recipients and state transitions are selected by Core, not the frontend.

Ticket QR codes include the booking code, screening times in Vietnam time, seats,
cinema and auditorium. Ticket emails with `showtimeId` use an `AC1` credential
so the check-in page can identify the showtime automatically. The legacy
ticket-only request also accepts `showtimeId`. Staff select the showtime when
scanning an older email QR that contains only the original token.
For separate deployments, update Notification before the Core dispatcher sends
`showtimeId` in ticket payloads.

200 returns success/data/meta with eventId and status=accepted. This confirms
provider acceptance, not inbox delivery. Legacy ticket-only inputs return sent.
Errors: 400 malformed JSON, 401 missing/invalid service key, 410 expired message,
413 oversized body, 422 invalid type/data/link origin, 429 rate limited,
503 provider unavailable. EMAIL_NOT_CONFIGURED explicitly defers setup-time requests.
Health/readiness report deliveryConfigured; they do not send test messages.

Core's transaction writes business state and core.notification_outbox together.
The automatic dispatcher claims a leased row, closes its transaction before HTTP,
and retries uncertain delivery with the same event ID. Notification is stateless
and never accesses another service's database. No internal worker HTTP routes exist.
The same request may produce duplicate email after an ambiguous send/acknowledgement;
Message-ID does not guarantee exactly-once delivery. Core token and booking state
remain authoritative even when a delayed email has already reached a recipient.

Authentication links are encrypted while queued and invalidated/expired messages
are skipped. Pending payment/refund and ticket emails are suppressed if their
source state has advanced. Payloads are scrubbed after terminal dispatch outcomes.
Only allowlisted links are rendered. No arbitrary HTML, subject, attachments or
sender can be supplied through the API; Notification owns all templates.

Local: SMTP to Mailpit, http://localhost:8025. Cloud: Nodemailer SMTP on a host
that permits it, or the Gmail HTTPS adapter on Render Free. Provider credentials
belong only in Notification; NOTIFICATION_API_KEY is shared with Core. See
services/notification/README.md for configuration and delivery limitations.
