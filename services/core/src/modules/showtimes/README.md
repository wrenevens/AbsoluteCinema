# Showtimes

The public list, detail and seat availability read `core.showtimes`, `core.auditoriums`,
`core.seats`, `core.seat_holds` and booking assignments. The list exposes future
showtimes with `on_sale` status and interprets date/time filters in
`Asia/Ho_Chi_Minh`. It can also list past screenings for a requested day.

- Public reads use `GET /showtimes`, `GET /showtimes/:showtimeId`, and
  `GET /showtimes/:showtimeId/seats` under `/api/v1`.
- `/api/v1/showtimes/:showtimeId/seats/live` upgrades to a read-only WebSocket.
  PostgreSQL notifications from committed changes invalidate the corresponding
  seat snapshot. Subscribe from an origin configured in `CORS_ORIGIN` and
  refetch the snapshot on `seats.ready` and each `seats.changed` event.
- Admins and managers of the cinema use `GET` or
  `POST /cinemas/:cinemaId/showtimes`, `PUT /cinemas/:cinemaId/showtimes/:showtimeId`,
  and `PATCH /cinemas/:cinemaId/showtimes/:showtimeId/status`.
  Staff can list showtimes for check-in in their own cinema.
- Cancelling a draft, scheduled or on-sale showtime releases holds.
  Active bookings block cancellation.

From the repository root, run
`npm exec -- vitest run services/core/tests/showtimes.test.ts services/core/tests/payment-coordination.test.ts`.
The [testing guide](../../../../../docs/testing.md) covers the sales and check-in
integration checks on a migrated PostgreSQL test database.
