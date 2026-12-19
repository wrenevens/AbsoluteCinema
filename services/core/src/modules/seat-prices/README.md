# Seat prices

Stores the ticket price in integer VND by screening format and seat type in
`core.seat_prices`. Seat availability and checkout use this grid.

- Public reads use `GET /seat-prices` and
  `GET /seat-prices/:format/:seatType` under `/api/v1`.
- Admins set a grid entry with `PUT /seat-prices/:format/:seatType`.

From the repository root, run `npm exec -- vitest run services/core/tests/seat-prices.test.ts`.
