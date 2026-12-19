# User administration

Admins manage roles, cinema assignments and account locks under `/api/v1`.
Locking an account revokes its refresh sessions.

- `GET /users` lists users with filters and pagination.
  `GET /users/:userId` returns a user's administrative profile.
- `PUT /users/:userId/role` assigns a role and, for staff or managers, a
  cinema. `POST /users/:userId/lock` and `/users/:userId/unlock` change
  account status.
- Uses `core.users`, `core.user_profiles`, `auth.accounts`,
  `auth.user_roles` and `auth.refresh_tokens`.

From the repository root, run `npm exec -- vitest run services/core/tests/users.test.ts`.
