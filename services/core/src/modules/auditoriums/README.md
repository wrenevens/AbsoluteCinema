# Auditoriums

Manages room names and grid dimensions within a cinema. A resize that would
leave an active seat outside the grid returns `409 LAYOUT_CONFLICT`.

- Public reads use `GET /cinemas/:cinemaId/auditoriums` and
  `GET /auditoriums/:auditoriumId` under `/api/v1`.
- Admins and managers of the owning cinema create rooms with
  `POST /cinemas/:cinemaId/auditoriums` and update or delete them with
  `PATCH` and `DELETE /auditoriums/:auditoriumId`.
- Stores room data in `core.auditoriums`, linked to `core.cinemas` and
  the [seat layout](../seats/README.md).

From the repository root, run `npm exec -- vitest run services/core/tests/auditoriums.test.ts`.
