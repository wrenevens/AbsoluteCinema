# Seats and layouts

Stores seat coordinates, types and archival state in `core.seats`.
Room boundaries come from `core.auditoriums`. Booking-time availability
is handled by the [showtimes module](../showtimes/README.md).

- Public `GET /auditoriums/:auditoriumId/seats` returns paginated seats.
  `GET /auditoriums/:auditoriumId/seats/layout` returns the room grid and seats.
- Admins and managers of the owning cinema use
  `PUT /auditoriums/:auditoriumId/seats/layout` to replace the layout,
  `POST /auditoriums/:auditoriumId/seats` to add a seat, and
  `PATCH` or `DELETE /seats/:seatId` for individual seats.
  These routes use the `/api/v1` prefix.

From the repository root, run `npm exec -- vitest run services/core/tests/seats.test.ts`.
