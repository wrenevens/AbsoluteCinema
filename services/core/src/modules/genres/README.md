# Movie genres

Manages the genre catalog under `/api/v1`.

- `GET /genres` lists genres with pagination. `GET /genres/:genreId`
  returns a genre by ID.
- Admins create with `POST /genres` and update or delete with
  `PATCH` and `DELETE /genres/:genreId`.
- Stores genres in `core.genres`. Movies refer to them through
  `core.movie_genres`.

From the repository root, run `npm exec -- vitest run services/core/tests/genres.test.ts`.
