# holds

Draft temporary seat reservations.

- Tables: `showtimes, seat_holds, seats, bookings`.
- Routes (under `/api/v1`): `/showtimes/:showtimeId/holds`.
- Contract: `docs/api/core-api.md` and `docs/api/core-draft.md`.
- Tests: `services/core/tests/core-draft.test.ts` and opt-in `core-db.integration.test.ts`; see `CORE_HANDOFF.md`.
- Access control and request validation are enforced by Core, not the UI.
