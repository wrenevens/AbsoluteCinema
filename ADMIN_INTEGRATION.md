# Admin integration handoff

Base: main archive fd9cf03722efba6b1fd6534ced279467426024dd.
Scope: existing HTTP adapters only. No backend, database or OpenAPI changes.

| Domain     | Operations                | Persisted fields                                                                                   |
| ---------- | ------------------------- | -------------------------------------------------------------------------------------------------- |
| Cinema     | list/create/update/delete | name, address, city, phone                                                                         |
| Auditorium | list/create/update/delete | cinema on create, name, width, height                                                              |
| Genre      | list/create/update/delete | name                                                                                               |
| Movie      | list/create/update/delete | title, duration, description, release date, rating, director, actors, language, trailer, genre IDs |
| Seat price | list/update               | price for existing format/seat-type key                                                            |

HTTP mode is intentionally admin-only for this handoff. Login uses Core auth,
access token in memory, refresh cookie with credentials; demo role switch disabled.
Other roles and customer auth are outside scope. All five datasets hydrate together;
empty responses replace mock rows. If initial hydration fails, login does not enter
portal; errors are shown on explicit login. A failed reload after a successful write
can still leave stale data: refresh the page before retrying the write.
Other pages are still mock and may refer to old demo IDs. UI-only fields (status,
room format, branch email/hours, etc.) are not persisted; derived/display placeholders
are not authoritative. Seat layout canvas is not persisted, only room dimensions.
Movie form retains existing genre list when the primary selection is unchanged;
selecting another genre replaces it. Poster editing is not added.

## Manual acceptance (local database)

- Login as seeded admin. Network should show login, me, and five adapter reads.
- Create a cinema; edit name; reload browser; check persisted name.
- Create a room under it, set dimensions; edit name; reload; delete room then cinema.
- Create a genre, create a movie with that genre, edit movie, reload, delete movie then genre.
- Edit one seat price; reload; check price. Restore original price afterwards.
- Try deleting a cinema with an auditorium; expect backend error, not success.
- Stop Core and try saving; expect error; no success toast. Restart Core.
- Log out; check login screen. Reload after login to verify refresh cookie.
- Switch env to mock; verify original demo remains usable.

Run `npm run typecheck -w apps/web`, `npm run build -w apps/web`,
`npm run check` and review PR diff before merge. Static transpilation only was
performed in authoring environment; dependencies/runtime tests not verified.
