# Agent & Team Workflow

This document defines the working rules for implementing modules across Core, Payment, and Notification services. Follow it before changing code.

## 1. Read first

Before implementing any module, read the relevant docs:

| Doc | Purpose |
|---|---|
| `README.md` | Setup, commands, ports, repo layout |
| `docs/constraint.md` | Project requirements, security/testing/performance constraints |
| `docs/api/conventions.md` | **Mandatory shared API standard** (envelope, errors, auth, pagination, idempotency, logging, etc.) |
| `docs/api/core-api.md` | Core frozen contracts and module status |
| `docs/api/payment-api.md` | Payment draft contract (not frozen) |
| `docs/api/notification-api.md` | Notification draft contract (not frozen) |
| `docs/database/core.dbml` / `payment.dbml` | Design reference |
| `services/*/migrations/*` | **Executable schema source of truth** |

If a contract, DBML, and migration disagree, stop and resolve the mismatch before implementing handlers.

## 2. Non-negotiable rules

### Service boundaries
- Each service owns its own database. No cross-service SQL.
- Core/Payment/Notification communicate only through documented contracts/events.
- Do not expose internal DB fields, secrets, tokens, password hashes, or stack traces.

### API contract
- Follow `docs/api/conventions.md` for all endpoints.
- Use `/api/v1` prefix (except `/health`, `/ready`, `/api-docs`).
- JSON: `camelCase`; IDs: UUID strings; money: integer VND; timestamps: ISO 8601 UTC.
- Success envelope: `{ "success": true, "data": ..., "meta": ... }`.
- Error envelope: `{ "success": false, "error": { "code", "message", "details" }, "meta": { "requestId" } }`.
- Use stable error codes; do not make frontend logic depend on `error.message`.
- Validate inputs with Zod on the server. Reject unknown body fields where the contract expects strict objects.
- Use allowlisted sort fields; never interpolate raw `sortBy` into SQL.

### Database & transactions
- Knex migrations are the executable schema truth.
- Multi-table writes must run in one transaction.
- Map DB constraint failures to documented HTTP/error codes.
- Add indexes/pagination for list endpoints; keep `limit <= 100`.

### Security
- Never commit `.env` or secrets.
- Use parameterized queries/Knex bindings only.
- Enforce auth/authz/scope/ownership on protected endpoints; backend is the authority.
- Apply rate limits/body limits where required by conventions.

### Docs & tests
- Keep OpenAPI spec in sync (`services/<service>/openai.yaml` or generated spec workflow).
- Add/adjust tests for new behavior. At minimum, cover success and key error cases.
- Do not claim a contract is frozen if its doc says draft/on-working.

## 3. Implementation workflow

1. **Pick scope**
   - Confirm the module status in the relevant API doc (`READY`, draft, on-working).
   - Only implement frozen/approved behavior unless explicitly asked to draft.

2. **Create a branch**
   ```bash
   git checkout -b feat/<service>-<module>-<short-desc>
   ```

3. **Implement by layers**
   - Schema/validation (Zod)
   - Repository/service (DB access, transactions)
   - Router/controller (HTTP mapping, envelopes, errors)
   - Wire route in service app
   - OpenAPI spec/docs update
   - Tests

4. **Run checks locally**
   ```bash
   npm run lint
   npm run format:check
   npm run typecheck
   npm test
   # or targeted: npx vitest run services/core/tests/<file>.test.ts
   ```

5. **Update docs**
   - Update `services/<service>/openai.yaml` (or service OpenAPI source).
   - Update `README.md` if commands/URLs/behavior changed.
   - If contract changed, update the relevant `docs/api/*.md` and note impact.

6. **Commit & PR**
   - Small, focused commits.
   - PR should include: scope, contract/docs touched, migrations (if any), test evidence, known limitations.
   - Do not merge breaking contract changes silently.

## 4. Module implementation checklist

- [ ] Read relevant `docs/api/*`, `docs/constraint.md`, and migrations.
- [ ] Endpoint path/method/status codes follow conventions.
- [ ] Request params/query/body validated with Zod.
- [ ] Response DTO matches contract; no sensitive/internal fields.
- [ ] Errors use standard envelope and stable codes.
- [ ] Pagination/sort/filter rules enforced; sort fields allowlisted.
- [ ] Multi-table write uses transaction.
- [ ] DB constraint errors mapped to domain errors.
- [ ] Auth/authz/ownership/scope considered (or explicitly stubbed per existing pattern).
- [ ] OpenAPI spec updated.
- [ ] Tests added/updated and passing.
- [ ] `lint`, `format:check`, `typecheck`, `test` pass for affected scope.
- [ ] For large changes, please check and update README.md

## 5. Suggested PR template

```md
## What
- 

## Contract / Docs
- [ ] docs/api/... updated (if needed)
- [ ] openapi.yaml updated
- [ ] README updated (if needed)

## Database
- [ ] migration added/updated
- [ ] seed updated (if needed)

## Security / Validation
- [ ] Zod validation
- [ ] auth/scope/ownership handled or documented
- [ ] no secrets/sensitive fields exposed

## Tests
- [ ] unit/integration tests added
- [ ] npm run check / targeted tests output
```

## 6. When blocked

If a requirement is unclear (hold duration, refund policy, state transitions, etc.), do not invent a silent contract. Mark it as draft/on-working in docs, add a short note in the PR, and align with the team before freezing.
