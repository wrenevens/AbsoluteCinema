# Notification implementation and test report

Test date: 13 December 2026 (Asia/Ho_Chi_Minh).

## Test plan

| Area                  | Method and expected result                                                                                                                                                                                         |
| --------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| API contract          | Supertest against Express: authorized valid messages succeed; missing/wrong key, invalid/unknown fields, expired messages, unsafe links, malformed JSON and large bodies return documented errors.                 |
| Templates             | All nine types; escaped user text, Vietnamese dates and VND, payment QR distinct from ticket QR, no arbitrary HTML or attachments.                                                                                 |
| Providers             | SMTP configuration and Gmail OAuth adapter: MIME composition, token caching/refresh, acceptance, rejected authorization/send, disabled mode. External Gmail is not contacted by unit tests.                        |
| Durable Core queue    | Isolated PostgreSQL-compatible SQL tests: transaction rollback, encrypted auth links, deduplication, concurrent claims, retry/backoff, expiry, superseded states and payload scrubbing.                            |
| Real SMTP integration | Separate local PostgreSQL database, real Core API and HTTP dispatcher, standalone Notification process and Mailpit SMTP capture. Verify delivered auth link and login, password reset, business emails and PNG QR. |
| Hosted deployment     | Verify Render runtime, public health/OpenAPI, authentication/validation/error contracts and Core-to-hosted dispatch. Unconfigured provider must never report acceptance or exhaust queued-message attempts.        |
| Regression            | Repository lint/format/TypeScript/OpenAPI/tests; separate Notification coverage; existing Bank/Payment checks; CI database and browser suites.                                                                     |

## Local evidence

The required repository check passed on the branch rebased onto `aa4a3a7`:
lint, format, TypeScript, Core OpenAPI and 493 tests passed; six existing
PostgreSQL checks are skipped unless explicitly enabled. Web TypeScript,
Notification OpenAPI/Redocly, all 14 AP Bank and all 14 legacy Payment checks
also passed. The CI integration job separately enables PostgreSQL and Playwright.

The Notification suite passed all 48 tests. V8 includes every `src/**/*.ts` file,
including startup code: 93.89% lines, 90.67% statements, 90.17% branches and
85.71% functions; all four 60% gates passed.

The real SMTP integration passed twelve checks in a newly created database
`cinema_notify_e2e_5b21307a55e6`; existing Core/Payment/Bank data was not used as
test fixtures. The capture inbox ran on localhost; no external email was sent.

1. Core registration queues an encrypted verification link; HTTP dispatch reaches SMTP.
2. The captured verification link activates the account and login succeeds.
3. Password reset dispatch reaches the capture inbox.
4. Payment request SMTP acceptance.
5. Payment confirmation/ticket SMTP acceptance.
6. Payment expiry SMTP acceptance.
7. Booking cancellation SMTP acceptance.
8. Refund request SMTP acceptance.
9. Refund completion SMTP acceptance.
10. Refund attention SMTP acceptance.
11. Captured ticket includes an inline PNG QR; user-provided title is escaped.
12. Accepted auth payloads are cleared from the outbox.

Unit coverage also exercises lease contention, repeated SQL events, stale auth
tokens and booking/refund states, provider failure and disabled-provider deferral.
Gmail API behavior uses a fake HTTP provider in tests; real Gmail authorization,
SMTP with Gmail and final inbox delivery remain pending sender credentials.

## Corrections made during verification

- Added an explicit disabled provider for credential-free deployment. It returns
  `503 EMAIL_NOT_CONFIGURED`; Core defers without consuming its failure budget.
- Claims are processed sequentially so a later message cannot lose its lease
  while an earlier provider request is running.
- Auth links use authenticated encryption, and terminal outcomes erase payloads.
  Superseded/used tokens and advanced business states suppress stale messages.
- Compose TLS booleans are quoted strings, and SMTP settings belong to Notification.
- Settings parsing is a pure function; unit tests no longer depend on a local `.env`.
- Render builds run tests under `NODE_ENV=test`, preserving production runtime settings.
- CI's browser test caught a missing service-key mapping in Core's automatic timer.
  The mapping is explicit and the dispatcher key property is now required by
  TypeScript. A real isolated Core server subsequently dispatched to hosted Render
  automatically; the four timer checks passed without calling the dispatcher directly.
- The compatibility adapter accepts legacy ticket bodies with or without an end
  time, preserves their QR/text format and does not invent a zero-price display.
  Business email subjects include the booking code for mailbox lookup.

## Reproduction

From the repository root, install with `npm ci`, then run:

```sh
npm run check
npm run typecheck -w apps/web
npm run openapi:check -w services/notification
npm run test:coverage -w services/notification
npm run test:bank
npm run test:payments
```

The Docker/Playwright integration job runs the repository's PostgreSQL suites
and browser journeys, including Mailpit verification. Local standalone integration
uses the same migration chain and only localhost SMTP. `200 accepted` establishes
provider acceptance; neither these checks nor a stable Message-ID promise
exactly-once delivery or delivery to a real recipient's inbox.

## Deployment status

The separate Free Node 22 service is live at
https://absolutecinema-notification.onrender.com with Swagger at `/api-docs/`.
Initial source commit: `b4e0275`; service ID: `srv-dceu4gs0916s739783eg`;
first deployment: `dep-dceu4hc0916s739785ag`. Auto-deploy is off.

All fourteen hosted checks passed: health/readiness, generated documentation,
missing/invalid key, strict body validation, expired request, unapproved link,
authenticated disabled-provider deferral, malformed/oversized JSON, missing
internal route and request/correlation/security headers.

Local Core now targets this hosted URL using its dedicated backend key. Five
additional integration checks passed against a fresh PostgreSQL database:
Core registration queues an encrypted event, the hosted API authenticates Core,
`EMAIL_NOT_CONFIGURED` preserves the event and its zero attempt count, and a
second pass respects the retry delay. Existing local Core still has five bookings,
five payment bindings and two refund records; counts and total amounts match
before/after the migration check. Bank and hosted Payment were not redeployed.

Gmail is deliberately not configured. Notification returns `503` rather than
claiming delivery, and pending messages remain subject to their normal expiry.
Real SMTP acceptance was verified locally; real Gmail/inbox delivery is pending.
Render Free blocks SMTP ports 25/465/587, so its Gmail HTTPS adapter needs
`GMAIL_USER`, `GMAIL_CLIENT_ID`, `GMAIL_CLIENT_SECRET` and `GMAIL_REFRESH_TOKEN`.
Use a sender-authorized `gmail.send` token; store credentials only in Render.

Only the new additive Core migration is introduced; existing financial migrations
and Payment/Bank services are unchanged. Notification itself owns no database.
