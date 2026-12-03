# Customer portal boundary

The customer portal is intentionally not implemented in this module yet.

Reserved areas:

- `api/` — customer-facing REST adapters and query keys
- `components/` — customer-specific compositions
- `features/` — booking, movies, auth and other workflows
- `layouts/` — customer portal layout shells
- `pages/` — customer route pages

Shared shadcn/ui primitives live in `../components/ui/` and should be imported
from `@/components/ui/*`. Do not import admin-specific components into this
module.
