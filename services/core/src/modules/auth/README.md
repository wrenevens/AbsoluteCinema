# Authentication

Registers and verifies accounts, issues sessions, rotates refresh tokens,
and handles sign-out and password changes or resets.

All routes are under `/api/v1/auth`.

- `POST /register`, `/verify-email` and `/resend-verification` handle signup.
- `POST /login`, `/refresh` and `/logout` handle sessions.
- `POST /forgot-password`, `/reset-password` and `/change-password` handle
  password changes. `GET /me` returns the authenticated profile.
- Reads or writes `auth.accounts`, `auth.user_roles`, `auth.refresh_tokens`,
  `auth.one_time_tokens`, `core.users` and `core.user_profiles`. Email tasks
  go to the [Core outbox](../notifications/README.md).

From the repository root, run
`npm exec -- vitest run services/core/tests/auth.test.ts services/core/tests/auth.tokens.test.ts`.
