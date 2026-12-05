# Combos

Core owns the concession catalog in `core.combos` and `core.combo_details`.
`GET /api/v1/combos` is public and paginated. An admin can create, update and
archive combos with `POST /combos`, `PATCH /combos/:comboId` and
`DELETE /combos/:comboId` under `/api/v1`. Archives stay in the database for
historical booking references.

From the repository root, run `npx vitest run services/core/tests/combos.test.ts`.
