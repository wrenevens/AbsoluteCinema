# Analytics reports

`GET /api/v1/reports/analytics` reports revenue, refunds, tickets and
occupancy by period, cinema, movie and format, with paginated showtime rows.
Date boundaries use `Asia/Ho_Chi_Minh`. Admins see the system. Managers see
their assigned cinema.

Reports read `core.showtimes`, `core.cinemas`, `core.movies`,
`core.bookings`, `core.booking_seats`, `core.booking_refunds`,
`core.seats` and `core.seat_prices`.

Run the reports API cases without a separate database server using
`npm exec -- vitest run services/core/tests/operations.test.ts -t 'analytics reports'`.
For full PostgreSQL checks, use the [integration setup](../../../../../docs/testing.md)
and run the two report scenarios from the repository root.

```sh
RUN_POSTGRES_TESTS=1 npm exec -- vitest run services/core/tests/postgres.test.ts -t 'reporting|analytics'
```
