# Customer portal API

`api/` contains typed Core HTTP adapters for the customer catalog, venues and authentication. The customer routes and TanStack Query features call these adapters through the existing `pages/` and `features/` directories in `src/`.

See the [customer API handoff](../../../../docs/api/customer-api.md) for the current endpoints, proposed booking contracts and remaining frontend work.

## Booking data flow

Booking views dispatch actions for showtime filters, seat selection and combo quantities. React Router stores showtime selections in the URL, so an existing link can restore a selection. Each booking screen mounts a `BookingDraftProvider` that uses `useReducer` for client-side seat and combo changes. Views read the current draft and dispatch actions through React Context.

The live seat hold dispatcher sends the requested change to Core through a TanStack Query mutation. The query cache publishes the confirmed layout to the seat map and refreshes availability if a hold fails. Seat availability, prices and expiration times come from Core. Form inputs and presentation state stay local to the view.

The seat map and checkout share the same booking session. Checkout sends an idempotency key to Core and opens the booking result page, where the customer can confirm the local simulated payment and view the ticket QR.
