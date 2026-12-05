## Ticket check-in

Core uses `core.bookings` and `core.showtimes` to atomically check in paid
bookings through `POST /api/v1/cinemas/:cinemaId/showtimes/:showtimeId/check-in`.
Repeated scans return the original timestamp. See the sales catalog PostgreSQL
integration check for eligible tickets, unknown tokens, scope and retries.
