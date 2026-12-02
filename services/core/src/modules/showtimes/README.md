# showtimes

Draft showtime CRUD and availability.

- Tables: `showtimes, auditoriums, movies, seats, seat_prices, seat_holds, booking_seats`.
- Routes (under `/api/v1`): `/showtimes, /admin/showtimes`.
- Contract: `docs/api/core-api.md` and `docs/api/core-draft.md`.
- Tests: `services/core/tests/core-draft.test.ts` and opt-in `core-db.integration.test.ts`; see `CORE_HANDOFF.md`.
- Access control and request validation are enforced by Core, not the UI.
