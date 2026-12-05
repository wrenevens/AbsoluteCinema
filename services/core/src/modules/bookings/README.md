# Booking and cancellation

Core owns seat holds, bookings, seat assignments, and cancellation rules.
Configure the policy in the HTTP admin portal at `/admin/settings`. See
[Core API](../../../../../docs/api/core-api.md#610-checkout-and-cancellation-implemented-draft)
for hold, checkout, lookup, cancellation and payment routes.

Payment owns the simulated transaction. Core uses `PAYMENT_INTERNAL_URL` and
both services use the same `SERVICE_API_KEY`. Refunds retry from Core's
`booking_refunds` queue. See the Payment contract for implementation scope.

Run `npm exec -- tsx services/core/tests/booking-policy.postgres.integration.ts`
against migrated, seeded local databases. It rolls back fixtures in both databases.
