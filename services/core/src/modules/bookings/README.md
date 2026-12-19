# Booking and cancellation

Core owns seat holds, bookings, seat assignments, and cancellation rules.
Configure the policy in the admin portal at `/admin/settings`.

## API

All routes use `/api/v1`.

- `PUT` and `DELETE /showtimes/:showtimeId/hold` reserve or release seats.
- `POST /bookings` checks out. `GET /bookings/:bookingId` reads the booking.
  `POST /bookings/:bookingId/payment` starts payment and
  `POST /bookings/:bookingId/cancel` requests cancellation.
- `POST /bookings/lookup` and `/bookings/lookup/cancel` verify the booking
  code and contact details. `GET /me/bookings` lists a customer's bookings.
- `GET /admin/bookings` and `/admin/bookings/:bookingId` provide operational
  reads. Only admins can call `POST /admin/bookings/:bookingId/cancel` and
  `GET` or `PUT /admin/booking-policy`.

See the [Core API guide](../../../../../docs/api/core-api.md#610-checkout-and-cancellation-implemented-draft)
for payloads and status details.

## Storage and tests

Core uses `core.seat_holds`, `core.bookings`, `core.booking_seats`,
`core.booking_combos`, `core.booking_policy`, `core.booking_payments`,
`core.booking_refunds` and `core.webhook_events`.

Payment owns captures and refunds. Core uses `PAYMENT_INTERNAL_URL` and
`SERVICE_API_KEY` for the local simulator and older simulated refunds. In AP
Bank mode, Core tracks asynchronous payment bindings and settles through signed
webhooks and polling. See the [Payment contract](../../../../../docs/api/payment-api.md).

New guest checkouts require a contact phone for ticket lookup. An older ticket
without a contact phone remains accessible in the original booking session.

From the repository root, run
`npm exec -- vitest run services/core/tests/booking-schemas.test.ts services/core/tests/payment-coordination.test.ts`.
See the [testing guide](../../../../../docs/testing.md) for integration checks
that require a migrated PostgreSQL test database.
