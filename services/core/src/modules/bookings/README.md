# Booking and cancellation

Core owns seat holds, bookings, seat assignments, and cancellation rules.
Configure the policy in the HTTP admin portal at `/admin/settings`. See
[Core API](../../../../../docs/api/core-api.md#610-checkout-and-cancellation-implemented-draft)
for hold, checkout, lookup, cancellation and payment routes.

Payment owns captures and refunds. Core uses `PAYMENT_INTERNAL_URL` and
`SERVICE_API_KEY` for the local simulator and older simulated refunds. In AP
Bank mode, Core tracks asynchronous payment bindings and settles through signed
webhooks and polling. See the [Payment contract](../../../../../docs/api/payment-api.md).

New guest checkouts require a contact phone for ticket lookup. An older ticket
without a contact phone remains accessible in the original booking session.

Run `npm exec -- tsx services/core/tests/booking-policy.postgres.integration.ts`
against migrated, seeded local databases. It rolls back fixtures in both databases.
