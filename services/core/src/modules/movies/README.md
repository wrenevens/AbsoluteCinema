# Movies

Manages the movie catalog and title suggestions. Schedule filters match a
single future, on-sale showtime before pagination.

- Public reads use `GET /movies`, `GET /movies/suggest` and
  `GET /movies/:movieId` under `/api/v1`.
- Admins create with `POST /movies` and update or delete with
  `PATCH` and `DELETE /movies/:movieId`.
- Writes `core.movies`, `core.movie_details` and `core.movie_genres`.
  Reads `core.genres` for genre validation and the showtime and venue
  tables for schedule filters.

From the repository root, run
`npm exec -- vitest run services/core/tests/movies.test.ts services/core/tests/movies.write.test.ts services/core/tests/movies.openapi.test.ts services/core/tests/movie-schedule-filters.test.ts`.
