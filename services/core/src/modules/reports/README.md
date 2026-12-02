# reports

Draft paid booking summary.

- Tables: `bookings, booking_seats, showtimes`.
- Routes (under `/api/v1`): `/reports/summary`.
- Contract: `docs/api/core-api.md` and `docs/api/core-draft.md`.
- Tests: `services/core/tests/core-draft.test.ts` and opt-in `core-db.integration.test.ts`; see `CORE_HANDOFF.md`.
- Access control and request validation are enforced by Core, not the UI.
