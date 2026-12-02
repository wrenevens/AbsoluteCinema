# users

Draft profiles and user administration.

- Tables: `users, user_profiles, auth.accounts, auth.user_roles`.
- Routes (under `/api/v1`): `/users`.
- Contract: `docs/api/core-api.md` and `docs/api/core-draft.md`.
- Tests: `services/core/tests/core-draft.test.ts` and opt-in `core-db.integration.test.ts`; see `CORE_HANDOFF.md`.
- Access control and request validation are enforced by Core, not the UI.
