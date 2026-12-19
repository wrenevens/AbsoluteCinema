# Cinemas

Manages cinema locations and contact details. All routes are under `/api/v1`.

- Public reads use `GET /cinemas` for the paginated catalog and
  `GET /cinemas/:cinemaId` for a cinema's details.
- Admins use `POST /cinemas` and `PATCH` or `DELETE /cinemas/:cinemaId`.
  Deletion can return `409` when other records still reference the cinema.
- Stores identities in `core.cinemas` and addresses, cities and phone numbers
  in `core.cinema_details`.

From the repository root, run `npm exec -- vitest run services/core/tests/cinemas.test.ts`.
