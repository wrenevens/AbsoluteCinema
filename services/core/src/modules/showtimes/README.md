# Public showtimes

The public list, detail and seat availability read `core.showtimes`, `core.auditoriums`,
`core.seats`, `core.seat_holds` and booking assignments. The list exposes future
showtimes with `on_sale` status and interprets date/time filters in Asia/Ho_Chi_Minh.

Run the integration check against a migrated and seeded development database with
`npm exec -- tsx services/core/tests/sales-catalog.postgres.integration.ts`.
Test fixtures are rolled back.
