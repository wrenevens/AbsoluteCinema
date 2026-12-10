# Payment Service Render migration � test report

Date: 10 December 2026 (Asia/Saigon).

## Result

- Payment acceptance: **24 passed**.
- AP Bank regression: **14 passed**; bank source and hosted deployment unchanged.
- Latest group-branch repository tests: **310 passed**.
- ESLint, TypeScript typecheck and cinema production build: passed.
- Render Blueprint: passed the official JSON Schema, with Free plans only.
- Repository-wide formatting: existing failures remain across inherited files
  (the Windows checkout also exposes CRLF differences). New Payment files are
  formatted. No broad formatting rewrite was applied to the bank or team code.

These checks ran in the clean `feat/render-payment-service` release based on the
latest group payment branch. The user's original checkout has an unfinished
Core/frontend merge; it was preserved instead of being used as a test baseline.

## Scope

The acceptance suite executes the production bank SQL and portable Payment SQL
in **two different embedded PostgreSQL databases**. The Node adapter test uses a
real loopback HTTP listener. It does not use a hosted Render PostgreSQL connection.
Hosted TLS, Render cold starts and live Core/bank callbacks require a deployment
smoke test after access, endpoints and credentials are configured.

## Acceptance scenarios

1. PASS � create returns an AP Bank QR and fixes amount, recipient, reference and deadline.
2. PASS � bank approval posts once and emits a durable success event.
3. PASS � matching idempotency retries return the same payment; conflicting amount rejects.
4. PASS � bank deadline retries cannot extend the original checkout.
5. PASS � cancellation fences approved attempts and prevents a debit.
6. PASS � cancellation after completion reports success and cannot erase a transfer.
7. PASS � insufficient funds declines an attempt while allowing another payer attempt.
8. PASS � expired bank payments reject approval and finalize without debit.
9. PASS � partial refunds post separately, replay safely and enforce the cumulative cap.
10. PASS � unauthorized JWTs, wrong audience, excessive TTL and wrong scope reject.
11. PASS � Payment and Bank use separate databases with no shared schemas.
12. PASS � exclusive worker leases and stale completion fencing prevent duplicate effects.
13. PASS � webhook failures persist; retries have the same event ID and valid raw-body HMAC.
14. PASS � all new refund postings remain balanced with the original ledger.
15. PASS � a bank create that commits before a lost response is recovered without another checkout.
16. PASS � a refund with insufficient merchant funds remains queued and resumes after funding.
17. PASS � portable migrations apply once on a database with no Supabase roles or extensions.
18. PASS � migrations need only an ordinary database owner and reject changes to applied versions.
19. PASS � worker scheduler never overlaps, retries failures, and shuts down without new timers.
20. PASS � Render HTTP adapter binds correctly, checks readiness, limits bodies and protects job triggers.
21. PASS � configuration rejects bank database reuse, private signing keys and missing deployment secrets.
22. PASS � data transfer preserves references and JSON, clears process leases, and rejects corrupt or duplicate imports.

## Migration changes and fixes

- Replaced Deno/Edge startup, project keys, Vault and Supabase cron with a Node
  process, a dedicated PostgreSQL URL and a durable in-process worker.
- Removed Supabase-specific database role/extension assumptions. Migrations pass
  under an ordinary owner without superuser or role-creation permission.
- Startup migrations are transactional, serialized and checksummed. Checksums
  normalize Windows/Linux line endings; financial migrations are forward-only.
- Corrected the Blueprint's quoted `off` value so YAML parsers keep a string.
- Isolated npm install/start commands from the monorepo's workspace tooling.
- Verified lost provider responses and insufficient-funds refunds remain
  recoverable with stable references and no duplicate money movement.
- Added checksummed data export/import; provider credentials are excluded,
  process leases reset, and populated destinations are rejected.
- Added an independent Payment acceptance CI job. It does not bypass the existing
  quality job or hide inherited formatting failures.

## Live status and limitations

No Render resources were created and no live data was imported, deleted or
retired. The Render browser requires sign-in; deployed Bank/Core URLs and
integration secrets are still needed. Existing Supabase Payment data, if any,
must use the documented pause/export/import/cutover procedure.

Free Render services sleep after 15 idle minutes and do not process jobs while
asleep. Queued work resumes on wake; this is not an always-on worker. Free
PostgreSQL expires after 30 days, has no managed backups, and is limited to one
active free database per workspace. The Blueprint does not provision paid
resources. A bank API integration key and the versioned checkout/refund API are
prerequisites for live payment acceptance.

## Deployment before Core is hosted � 10 December 2026

- Added explicit `PAY_CORE_DELIVERY_ENABLED=false` configuration. Callback events
  remain queued without leases or delivery attempts; enabling a real callback
  delivers the original stable event ID with its HMAC signature.
- All 23 Payment acceptance cases passed after this change. Lint, typechecking,
  and the official Render Blueprint schema validation also passed.
- A separately executed Bank merchant bootstrap check passed: zero starting
  funds, no staff role, one scoped integration key, audit records and rejection
  of duplicate live-key issuance. It uses production Bank SQL in an isolated DB.
- Bank frontend verified at https://ap-bank.vercel.app/. The existing Supabase
  bank currently lacks migration 010; its installation and merchant credential
  issuance are prepared and await action-time approval.
- Render PostgreSQL is Available in Singapore on Free, PostgreSQL 17.12, with
  external access blocked. Its displayed expiry is 9 January 2027.
- The web-service creation form is prepared; it has not been submitted. Core
  is not deployed, so hosted end-to-end callback verification remains pending.


## Hosted deployment fix

Live authenticated checkout exposed double encoding of JSON by postgres.js when
already serialized strings were bound directly as jsonb. Payment dispatch, worker
commands and snapshot import now bind text before casting to jsonb. A regression
uses the production PostgreSQL client against PostgreSQL wire protocol backed by
PGlite, exercising parameter OID negotiation, real serialization, worker claims
and snapshot restoration. All 24 Payment tests passed after this fix.

The development PC clock was about 102 seconds ahead of Render. Hosted smoke
tokens use observed HTTPS server time; production JWT lifetime and clock-skew
validation remain strict. No system clock or authentication protection changed.

The Bank extension and AbsoluteCinema merchant integration have now been applied
with user approval. The merchant starts at zero balance with no staff privileges.
The scoped credential is configured in Render and was not printed or committed.
