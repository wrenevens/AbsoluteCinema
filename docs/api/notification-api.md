# Notification Service API — Draft Contract

| Property | Value |
|---|---|
| Service | Notification (`@cinema/notification`) |
| Base URL | `http://localhost:3002/api/v1` |
| Status | Draft — not frozen |
| Prerequisite | [conventions.md](./conventions.md) |

Notification owns **no database tables** (see the note in
[core.dbml](../database/core.dbml)). The service skeleton currently exposes only
`/health` and `/ready`.

## 1. Planned endpoints (unfrozen)

| Method | Path | Access | Notes |
|---|---|---|---|
| POST | `/notifications/email` | Service token | Send a ticket email to a Core-provided address. |
| GET | `/notifications/:notificationId` | Service token | Delivery status for diagnostics. |

Envisioned request:

```json
{
  "to": "customer@example.com",
  "template": "ticket-issued",
  "data": {
    "bookingCode": "AB3DE7K9P2",
    "movieTitle": "Interstellar",
    "showtime": "2026-12-01T12:00:00Z",
    "seats": ["A1", "A2"],
    "qrPayload": "https://example.local/t/AB3DE7K9P2"
  }
}
```

## 2. Constraints

- Local development uses Mailpit (SMTP `localhost:1025`, UI `http://localhost:8025`).
- Email content must escape user-supplied values (ticket delivery is HTML).
- Never log email bodies, addresses beyond what is required for diagnostics, or SMTP credentials.
- Notification does not read Core or Payment databases; all data arrives in the request.

## 3. Blocking decisions before freeze

- Event triggers (ticket issued, booking cancelled, payment failed).
- Retry/backoff policy and delivery history storage (if any).
- Template ownership and Vietnamese locale formatting.
