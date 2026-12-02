# auditoriums

Auditorium CRUD.

- Tables: `auditoriums`.
- Routes (under `/api/v1`): `/cinemas/:cinemaId/auditoriums, /auditoriums/:auditoriumId`.
- Contract: `docs/api/core-api.md` and `docs/api/core-draft.md`.
- Tests: `services/core/tests/core-draft.test.ts` and opt-in `core-db.integration.test.ts`; see `CORE_HANDOFF.md`.
- Access control and request validation are enforced by Core, not the UI.
