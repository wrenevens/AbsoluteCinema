# Cinema assistant

Authenticated chat answers cinema questions using public catalogs. Core checks
for an active login and the `chat:use` permission before processing a request.

- `POST /api/v1/chat/messages` accepts a message and optional conversation
  history and returns an answer and updated history when configured.
- `POST /api/v1/chat/history` restores history for the same active login.
- Has no chat table. The client retains the encrypted history supplied by Core.
  The module reads session state through [Auth](../auth/README.md) and uses the
  movie, cinema, showtime and combo repositories for catalog lookups.

From the repository root, run `npm exec -- vitest run services/core/tests/chat.test.ts`.
Tests use a mock provider.
