# Admin Portal API integration

`/admin` uses the Core REST API. Set `VITE_CORE_API_URL` in
`apps/web/.env.local` if Core runs at a different address. The default is
`http://localhost:3000/api/v1`.

The portal shares the SPA sign-in and refresh flow. It keeps access tokens in
memory and uses the Core refresh cookie. The role and assigned cinema come from
`GET /auth/me`. Core enforces permissions and cinema scope on protected
operations.

## Connected screens

| Screen                  | Core endpoints                                                               | Operations                                                                                    |
| ----------------------- | ---------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------- |
| Overview                | Catalog reads below                                                          | Counts real cinemas, auditoriums, movies and genres                                           |
| Cinemas                 | `/cinemas`, `/cinemas/:cinemaId`                                             | List, view, create, edit and delete                                                           |
| Auditoriums             | `/cinemas/:cinemaId/auditoriums`, `/auditoriums/:auditoriumId`               | List, view, create, resize and delete                                                         |
| Seat map                | `/auditoriums/:auditoriumId/seats/layout`                                    | View and replace the layout with regular, VIP and couple seats                                |
| Movies and genres       | `/movies`, `/genres` and their item endpoints                                | List, create, edit and delete. Movie writes use genre IDs and support poster and trailer URLs |
| Seat prices             | `/seat-prices`, `/seat-prices/:format/:seatType`                             | List and update prices                                                                        |
| Showtimes and calendar  | `/cinemas/:cinemaId/showtimes` and its schedule and status endpoints         | List by cinema, view by local date, create, reschedule and advance status                     |
| Combos                  | `/combos`, `/combos/:comboId`                                                | List, create, edit and archive                                                                |
| Customers and employees | `/users`, `/users/:userId`, `/role`, `/lock`, `/unlock` on the user resource | List by role, assign roles and cinemas, lock and unlock                                       |
| Check-in                | `GET /cinemas/:cinemaId/showtimes`, `POST /cinemas/:cinemaId/showtimes/:showtimeId/check-in` | Select an on-sale or started showtime, submit the ticket credential and distinguish duplicate scans |
| Booking management      | `GET /admin/bookings`, `GET /admin/bookings/:bookingId`, `POST /admin/bookings/:bookingId/cancel` | Filter bookings, view seats and combos, and let admins cancel eligible bookings and follow the refund |
| Ticket list             | `GET /cinemas/:cinemaId/showtimes/:showtimeId/attendees` | View paid and checked-in bookings and their seats for the selected showtime |
| Revenue and summary reports | `GET /reports/analytics` | View totals, breakdowns and paginated showtime records for the applied filters |
| Booking policy          | `GET/PUT /admin/booking-policy`                                              | Read and save cancellation and refund policy                                                  |

Admins can manage all cinemas. Managers can manage auditoriums, seat maps and
showtimes in their assigned cinema. Staff can check in tickets at their assigned
cinema and view its rooms and seat maps. For manual check-in, the operator
selects a showtime and enters the token. A QR from a paid booking owner’s receipt
also carries the showtime ID so the operator can scan it directly.

Admins can see bookings and reports across cinemas. Managers can see them for
their assigned cinema. Staff can see the ticket list for their assigned cinema.
Only admins can cancel bookings. The booking detail shows the cancellation
deadline when policy permits cancellation and the pending state while payment
reconciliation runs. Core checks the current booking and policy again when the
admin confirms.

Admins and scoped managers can cancel draft, scheduled, and on-sale showtimes
after resolving any active bookings. Cancellation releases holds and removes the
showtime from public listings. The portal uses combo management and the seat
price grid for the required catalog operations. Service logs remain available
through the service runtime.
See [Core contracts](./core-api.md#611-operations-and-reporting) for endpoint and
status details.

## Verification

See [Admin integration](../../ADMIN_INTEGRATION.md) for the local walkthrough.
