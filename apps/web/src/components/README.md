# Shared components

This directory is the shared UI boundary for the admin and customer portals.

- `ui/` contains copied and customized shadcn/ui primitives.
- Portal-specific compositions belong in `admin/components` or `customer/components`.
- Shared components must not import portal data, permissions, routes or APIs.
