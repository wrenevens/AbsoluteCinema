# Core-only implementation — provisional contract

This is an explicitly requested development draft, not a frozen replacement for
team contracts. Payment and Notification are untouched. All paths below have the
`/api/v1` prefix. Runtime Swagger at `/api-docs` and `/openapi.json` combines the
existing genre spec with request schemas registered by the new routers.

## Reconciled design decisions (review before PR)

- Latest DBML is ahead of migrations: seats and combos support archive, prices
  are keyed by `(format, seat_type)`, and showtimes have `draft`/`cancelled`.
  New migrations 07–09 reconcile these changes and add missing booking tables.
  No existing applied migration is edited. Migrations 07/08 are forward-only;
  take a backup before migrating a database containing valuable data.
- Seat layout replaces active seats atomically by archiving previous rows;
  historical seat references are preserved. Room resize/layout writes are blocked
  for scheduled/on-sale/started showtimes. Room deletion can purge archived seats
  only if no historical foreign key prevents it.
- Price API is now `/seat-prices/:format/:seatType`, GET collection has nine rows.
  This is a breaking change from the older frozen contract; the seed copies the
  same demo price across formats, not a final commercial pricing policy.
- Combo deletion archives the row rather than destroying booking history.
- Basic JWT auth uses Node crypto HS256 (existing dependency set), bcryptjs,
  15-minute access tokens, DB-hashed rotating refresh tokens, seven-day refresh
  TTL, scoped roles checked in DB, and Origin checks on refresh/logout. Final
  library choice (jose), service tokens and full auth lifecycle still need review.
- Registration creates an unverified customer. Email verification/password reset
  delivery is intentionally pending Notification. Seeded admin can log in.

## Draft routes

| Method | Route | Access / notes |
| --- | --- | --- |
| POST | /auth/login | email, password; cookie + accessToken |
| POST | /auth/register | email, password, fullName; unverified account |
| POST | /auth/refresh | refresh cookie, trusted Origin |
| POST | /auth/logout | refresh cookie, trusted Origin |
| GET | /auth/me | authenticated actor |
| GET/PATCH | /users/me | own profile; fullName, phoneNumber, dateOfBirth |
| GET | /users | admin paginated |
| GET/PATCH | /users/:userId | admin; role, cinemaId, locked (all required for PATCH) |
| GET | /showtimes | public, paginated; cinemaId, movieId, date, format, status |
| GET | /admin/showtimes | admin/manager scoped; includes drafts |
| GET | /showtimes/:showtimeId | public non-draft/non-cancelled |
| POST | /showtimes | admin/manager scoped; cinemaId, auditoriumId, movieId, startTime, endTime, format, status |
| PATCH/DELETE | /showtimes/:showtimeId | admin/manager scoped; cinemaId immutable |
| GET | /showtimes/:showtimeId/seats | full active seat availability and current price |
| POST | /showtimes/:showtimeId/holds | seatIds, optional holdToken; returns secret token and expiry |
| DELETE | /showtimes/:showtimeId/holds | holdToken; releases matching session |
| POST | /bookings | guest or authenticated; showtimeId, seatIds, contactName, contactEmail, optional holdToken, combos [{comboId,quantity}] |
| GET | /bookings | authenticated; own customer bookings or assigned cinema or admin |
| GET | /bookings/:bookingId | same ownership/scope, includes seats and combos |
| POST | /bookings/lookup | code + email; no contact information returned |
| POST | /bookings/guest-cancel | code + email; guest pending booking only |
| POST | /bookings/:bookingId/cancel | scoped authenticated, pending only |
| POST | /bookings/check-in | staff/manager/admin scoped; QR token, paid booking only |
| GET | /reports/summary | admin/manager scoped; cinemaId, movieId, from, to; paid revenue, ticket and booking counts |

## Temporary policy decisions

Five-minute seat hold, ten-minute pending booking, maximum ten seats per request.
Hold/booking operations lock the showtime in a transaction, use server prices,
and prevent conflicts. Expired pending bookings release seat rows lazily at the
next booking request; no scheduler is included. Holds are optional for the draft
booking API. No endpoint marks a booking paid, triggers a refund, issues a QR via
email, or makes a call to another service. No paid cancellation policy, payment
webhook, outbox worker, full status transition policy, scheduling-overlap policy,
occupancy report, or no-orphan-seat rule is finalized here. Confirm all of these
with the team before product implementation. Report figures are legitimately zero
until payment integration supplies paid bookings. Refresh token reuse revokes the
refresh family; already-issued access tokens remain valid up to their expiry
unless the account is locked. Additional security and lifecycle tests are needed.

## Verification

Runtime dependencies were unavailable in the authoring environment; all checks
requiring npm installation and a PostgreSQL instance remain to be run locally.
The draft is not a release or a claim of full assignment compliance. See
`CORE_HANDOFF.md` for commands, limitations and test scope.
