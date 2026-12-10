# Payment Service — Render deployment and test report

Date: 10 December 2026 (Asia/Saigon).

## Deployment result

Payment is live at https://absolutecinema-payments.onrender.com/api/v1.
Render reports deployment 79280f03bb4fee07451816a7936745cfd5679233 as Live.
Both the Node web service and its dedicated PostgreSQL database use Free plans
in Singapore. PostgreSQL public access is blocked. The displayed database expiry
is 9 January 2027. AP Bank remains on Supabase with https://ap-bank.vercel.app/.

The approved Bank checkout/refund extension (migration 010) is installed.
AbsoluteCinema merchant account 100025 is active, with exactly one live scoped
integration credential configured as Render PAY_BANK_KEY. Hosted SQL verification
confirmed zero staff roles, zero balance, one cancelled smoke checkout and zero
posted payments. No credential was printed, committed or included in this report.

Core is not deployed. PAY_CORE_DELIVERY_ENABLED=false keeps durable callback
events queued and unclaimed. No substitute callback URL is configured. Re-enable
delivery after setting Core's real HTTPS callback URL and matching webhook secret.
Core's private signing key and environment are prepared only in the local setup
directory; Payment contains only Core's public verification JWKS.

## Validation

- Payment acceptance: 24 passed, including production PostgreSQL driver protocol
  serialization and queued-event delivery after Core is configured.
- Hosted smoke checks: 12 passed, listed below.
- ESLint and TypeScript checks: passed after the final code fix.
- Render Blueprint: official schema validation passed; Free resources only.
- Earlier full migration baseline: 310 repository tests, 14 Bank regression tests
  and frontend build passed. No Core/frontend/Bank source changed in later fixes.
- Repository-wide formatting has inherited failures and CRLF differences; no
  unrelated formatting or unfinished merge was rewritten.

## Problems found and fixed

1. Real postgres.js parameter negotiation JSON-encoded already serialized strings
   a second time. This broke hosted checkout validation despite the original
   embedded-DB adapter passing. Dispatch, worker commands and snapshot import now
   bind serialized input as text before the JSONB cast. A new regression runs the
   actual production driver over PostgreSQL wire protocol backed by PGlite and
   exercises dispatch, worker claims, JSON restoration and snapshot import.
2. The initial configuration required a Core callback URL before Core was hosted.
   An explicit paused-delivery mode now preserves events for later delivery;
   missing URL and invalid configuration still fail when delivery is enabled.
3. The development PC clock is about 102 seconds ahead of Render. The hosted test
   uses observed HTTPS server time to mint its 60-second tokens. Production JWT
   validation and the system clock were not weakened or changed. Core's deployed
   clock must be synchronized when integration testing starts.
4. The Supabase SQL editor initially retained inspection text, causing a syntax
   error before changes. The complete replacement script was verified before a
   successful atomic retry. RLS stayed enabled, including the temporary result.

## Hosted checks

1. PASS — public health endpoint.
2. PASS — PostgreSQL readiness.
3. PASS — payment API rejects missing authentication.
4. PASS — payment API rejects wrong JWT audience.
5. PASS — manual worker rejects missing credentials.
6. PASS — authenticated checkout reaches AP Bank and returns the deployed Bank QR link.
7. PASS — idempotent retry returns the same checkout.
8. PASS — same request key rejects a changed amount.
9. PASS — read endpoint rejects an insufficient service scope.
10. PASS — cancel propagates to the Bank without a debit.
11. PASS — cancel retry remains cancelled.
12. PASS — authenticated worker trigger accepts a pass.

The successful smoke checkout was cancelled. No payer approval, money debit or
paid refund was executed. Hosted /health and database /ready both returned 200.

## Payment acceptance cases

1. PASS — create returns an AP Bank QR and fixes amount, recipient, reference and deadline.
2. PASS — bank approval posts once and emits a durable success event.
3. PASS — matching idempotency retries return the same payment; conflicting amount rejects.
4. PASS — bank deadline retries cannot extend the original checkout.
5. PASS — cancellation fences approved attempts and prevents a debit.
6. PASS — cancellation after completion reports success and cannot erase a transfer.
7. PASS — insufficient funds declines an attempt while allowing another payer attempt.
8. PASS — expired bank payments reject approval and finalize without debit.
9. PASS — partial refunds post separately, replay safely and enforce the cumulative cap.
10. PASS — unauthorized JWTs, wrong audience, excessive TTL and wrong scope reject.
11. PASS — Payment and Bank use separate databases with no shared schemas.
12. PASS — exclusive worker leases and stale completion fencing prevent duplicate effects.
13. PASS — webhook failures persist; retries have the same event ID and valid raw-body HMAC.
14. PASS — all new refund postings remain balanced with the original ledger.
15. PASS — a bank create that commits before a lost response is recovered without another checkout.
16. PASS — a refund with insufficient merchant funds remains queued and resumes after funding.
17. PASS — production PostgreSQL driver preserves JSON objects through dispatch, workers and snapshot import.
18. PASS — deployment before Core preserves unclaimed events and delivers them after enabling the callback.
19. PASS — portable migrations apply once on a database with no Supabase roles or extensions.
20. PASS — migrations need only an ordinary database owner and reject changes to applied versions.
21. PASS — worker scheduler never overlaps, retries failures, and shuts down without new timers.
22. PASS — Render HTTP adapter binds correctly, checks readiness, limits bodies and protects job triggers.
23. PASS — configuration rejects bank database reuse, private signing keys and missing deployment secrets.
24. PASS — data transfer preserves references and JSON, clears process leases, and rejects corrupt or duplicate imports.

## Remaining integration and hosting limits

Hosted paid-payment/refund flows and Core booking confirmation/webhooks still
need end-to-end verification after Core is deployed and a test payer is selected.
Those financial paths pass local production-SQL acceptance tests, but this report
does not claim that they have been exercised against hosted Core.

Free Render web services sleep when idle, delaying processing and callbacks.
Free PostgreSQL expires after 30 days and has no managed backups. Export records
before the displayed expiry or choose a separately approved hosting change.
See https://render.com/docs/free and services/payment/README.md.
