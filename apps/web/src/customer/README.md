# Customer portal API

`api/` contains typed Core HTTP adapters for the customer catalog, venues and authentication. The customer routes and TanStack Query features call these adapters through the existing `pages/` and `features/` directories in `src/`.

See the [customer API handoff](../../../../docs/api/customer-api.md) for the current endpoints, proposed booking contracts and remaining frontend work.

## Booking data flow

Booking views dispatch actions for showtime filters, seat selection and combo quantities. React Router stores showtime selections in the URL, so an existing link can restore a selection. The booking draft store publishes client-side seat and combo changes to its view through `useSyncExternalStore`. Each mounted booking screen has its own draft.

The live seat hold dispatcher sends the requested change to Core through a TanStack Query mutation. The query cache publishes the confirmed layout to the seat map and refreshes availability if a hold fails. Seat availability, prices and expiration times come from Core. Form inputs and presentation state stay local to the view.
