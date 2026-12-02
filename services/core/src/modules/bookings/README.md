# bookings

Draft pending booking, lookup and cancellation.

- Tables: `bookings, booking_seats, booking_combos, showtimes, seats, seat_prices, combos`.
- Routes (under `/api/v1`): `/bookings`.
- Contract: `docs/api/core-api.md` and `docs/api/core-draft.md`.
- Tests: `services/core/tests/core-draft.test.ts` and opt-in `core-db.integration.test.ts`; see `CORE_HANDOFF.md`.
- Access control and request validation are enforced by Core, not the UI.
