# auth

Draft JWT and refresh sessions.

- Tables: `auth.accounts, auth.user_roles, auth.refresh_tokens, core.users`.
- Routes (under `/api/v1`): `/auth`.
- Contract: `docs/api/core-api.md` and `docs/api/core-draft.md`.
- Tests: `services/core/tests/core-draft.test.ts` and opt-in `core-db.integration.test.ts`; see `CORE_HANDOFF.md`.
- Access control and request validation are enforced by Core, not the UI.
