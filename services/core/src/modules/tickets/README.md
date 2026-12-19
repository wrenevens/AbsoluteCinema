# Tickets and check-in

Core uses `core.bookings` and `core.showtimes` to atomically check in paid
bookings through `POST /api/v1/cinemas/:cinemaId/showtimes/:showtimeId/check-in`.
Repeated scans return the original timestamp. Staff and managers can work
within their assigned cinema. Admins can work across cinemas.

`GET /api/v1/cinemas/:cinemaId/showtimes/:showtimeId/attendees` returns the
roster of paid and checked-in bookings and their seat assignments from
`core.booking_seats` and `core.seats`. The [bookings module](../bookings/README.md)
implements this read route.

See the [PostgreSQL test setup](../../../../../docs/testing.md) and run
`RUN_POSTGRES_TESTS=1 npm exec -- vitest run services/core/tests/postgres.test.ts -t 'sales catalog and check-in'`.
