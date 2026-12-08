# Admin Portal Data Contract

| Property | Value |
|---|---|
| Consumer | Admin portal (`apps/web/src/admin`) |
| Contract | [`apps/web/src/admin/api/contracts.ts`](../../apps/web/src/admin/api/contracts.ts) |
| Default source | Mock (`apps/web/src/admin/api/mock.ts`) |
| Optional source | Core HTTP (`apps/web/src/admin/api/http.ts`) |
| Core API reference | [core-api.md](./core-api.md) |

The admin portal is **mock-first**. Pages never call `fetch` and never import seed
data directly; they import from `@/admin/api/dataset` and render whatever the
active adapter returns. This lets the backend evolve without rewriting screens.

---

## 1. How data flows

```text
page / component
      │
      ▼
@/admin/api/dataset ──────► seed arrays (mutated in place by hydration)
      ▲
      │
AdminApi adapter (mock | http)
      │
      ▼
Core REST API
```

- `api/contracts.ts` — the async `AdminApi` interface the backend implements
  against. This is the stable seam.
- `api/types.ts` — UI-shaped DTOs (`Movie`, `Booking`, `AnalyticsResult`, …).
- `api/mock.ts` — default adapter over the seeded demo dataset.
- `api/http.ts` — Core API adapter. Implemented domains are mapped into the
  same DTOs; everything else rejects with `AdminApiNotImplementedError`.
- `api/hydrate.ts` — when the HTTP source is enabled, copies implemented
  domains into the seed arrays **in place**, so module-level references held by
  list-page configs update automatically.
- `api/provider.tsx` — runs hydration once and exposes a version counter that
  `AdminLayout` subscribes to.

Select the source with `apps/web/.env.local`:

```dotenv
# Default: seeded demo data, no backend needed.
VITE_ADMIN_DATA_SOURCE=mock

# Use Core where implemented; keep mock data for missing domains.
VITE_ADMIN_DATA_SOURCE=http
VITE_CORE_API_URL=http://localhost:3000/api/v1
```

When `VITE_ADMIN_DATA_SOURCE=http`, the adapter sends
`Authorization: Bearer <token>` from `localStorage['abscinema.accessToken']`
when present. The portal's demo role switch is unrelated to that token.

---

## 2. The `AdminApi` interface

Every CRUD domain implements `CrudResource<T>`:

```ts
interface ReadResource<T> {
  list(query?: ListQuery): Promise<Paged<T>>;
  get(id: string): Promise<T | null>;
}

interface WriteResource<T> {
  create(input: CreateInput<T>): Promise<T>;
  update(id: string, input: UpdateInput<T>): Promise<T>;
  remove(id: string): Promise<void>;
}

type CrudResource<T> = ReadResource<T> & WriteResource<T>;
```

Pagination follows Core: `{ page, limit, totalItems, totalPages }`.
`ListQuery` carries `search`, `page`, `limit`, `branchId`, plus domain filters
such as `city`, `genreId`, and `ageRating`.

| Domain | `AdminApi` field | Mock | HTTP (Core) |
|---|---|---|---|
| Cinemas | `branches` | ✅ | ✅ `/cinemas` |
| Genres | `genres` | ✅ | ✅ `/genres` |
| Movies | `movies` | ✅ | ✅ `/movies` |
| Auditoriums | `rooms` | ✅ | ✅ `/cinemas/:id/auditoriums`, `/auditoriums/:id` |
| Seat pricing | `pricingRules` | ✅ | ✅ `/seat-prices` (list/get/update) |
| Showtimes | `showtimes` | ✅ | ⛔ not implemented |
| Surcharges | `surcharges` | ✅ | ⛔ not implemented |
| Concessions | `concessions` | ✅ | ⛔ not implemented |
| Combos | `combos` | ✅ | ⛔ not implemented / route not mounted |
| Customers | `customers` | ✅ | ⛔ not implemented |
| Employees | `employees` | ✅ | ⛔ not implemented |
| Bookings | `bookings` | ✅ | ⛔ not implemented |
| Tickets / check-in | `tickets` | ✅ | ⛔ not implemented |
| Audit logs | `auditLogs` | ✅ | ⛔ not implemented |
| Calendar | `calendar` | ✅ | ⛔ not implemented |
| Settings | `settings` | ✅ | ⛔ not implemented |
| Reports | `analytics` | ✅ | Core API available. Web HTTP adapter pending. |

Non-CRUD operations are modeled explicitly:

```ts
bookings.cancel(id): Promise<Booking>;
tickets.checkIn(id): Promise<Ticket>;
auditLogs.activities(): Promise<Activity[]>;
calendar.days(): Promise<CalendarDay[]>;
calendar.events(query?): Promise<CalendarEvent[]>;
settings.get() / settings.update(partial);
analytics.query(query?): Promise<AnalyticsResult>;
```

`AdminApiNotImplementedError` carries a `domain` string. The UI keeps working
because the mock dataset remains in place for those domains.

---

## 3. DTOs the backend should return

The adapter is allowed to **aggregate and derive**: one admin DTO does not have
to equal one REST resource. Field names below are what pages consume.

### Movie

```ts
interface Movie {
  id: string;
  title: string;
  duration: number; // minutes
  director: string;
  cast: string; // comma-separated display string
  genres: string[]; // genre names, not IDs
  releaseDate: string; // YYYY-MM-DD
  language: string;
  rating: string; // age rating label, e.g. "P", "T13", "T18"
  status: string; // "showing" | "coming-soon" | "stopped"
  revenue: number; // VND
  tickets: number;
  image: string; // poster URL
  description: string;
  trailer: string; // trailer URL
}
```

Core stores `genreIds`; the HTTP adapter resolves them to names using
`GET /genres` and writes names back to `genreIds` on create/update.

### Room (auditorium)

```ts
interface Room {
  id: string;
  branchId: string;
  branch: string; // cinema name
  name: string;
  format: string; // 2D | 3D | IMAX
  capacity: number; // width × height from Core
  seatMap: string; // "rows × columns", e.g. "10 × 14"
  status: string;
  occupied: number; // seats sold for the current scope
}
```

### PricingRule

```ts
interface PricingRule {
  id: string; // `${format}-${seatType}` for the HTTP adapter
  name: string;
  branch: string;
  seatType: string; // Standard | VIP | Couple
  format: string;
  price: number; // VND
  status: string;
  effectiveFrom: string; // YYYY-MM-DD
}
```

### Booking / Ticket

```ts
interface Booking {
  id: string;
  code: string;
  customer: string;
  phone: string;
  movie: string;
  showtime: string; // display date/time
  branch: string;
  seats: string; // "A1, A2"
  amount: number;
  payment: string;
  status: string; // pending | confirmed | cancelled | used
  createdAt: string;
}

interface Ticket {
  id: string;
  code: string;
  bookingCode: string;
  branchId: string;
  customer: string;
  movie: string;
  showtime: string;
  seat: string;
  status: string; // valid | checked-in | cancelled
}
```

### Reports / analytics

`analytics.query()` returns a single aggregate:

```ts
interface AnalyticsResult {
  bounds: { from: string; to: string };
  records: PerformanceRecord[]; // one row per showtime/movie/branch
  totals: AnalyticsSummary;
  timeSeries: AnalyticsGroup[];
  byBranch: AnalyticsGroup[];
  byMovie: AnalyticsGroup[];
  byFormat: AnalyticsGroup[];
  byStatus: AnalyticsGroup[];
}
```

`AnalyticsQuery` accepts `range | from | to | branchId | movieId | format |
status | granularity`. The backend can compute the aggregate server-side, or
expose raw performance rows and let the adapter group them.

The remaining DTOs (`Branch`, `Genre`, `Showtime`, `Surcharge`, `Concession`,
`Combo`, `Customer`, `Employee`, `AuditLog`, `SystemSettings`, `CalendarDay`,
`CalendarEvent`) are declared in [`types.ts`](../../apps/web/src/admin/api/types.ts).

---

## 4. What the backend still needs

These endpoints are consumed by the contract but not yet available in Core.
Implementing them with the shapes above only requires replacing the matching
`unsupportedCrud` / stub in `http.ts`; no page changes are needed.

| Contract area | Suggested Core routes |
|---|---|
| Showtimes | `GET/POST /showtimes`, `GET/PATCH/DELETE /showtimes/:id`, `GET /showtimes/calendar` |
| Surcharges | `GET/POST /surcharges`, `GET/PATCH/DELETE /surcharges/:id` |
| Concessions | `GET/POST /concessions`, `GET/PATCH/DELETE /concessions/:id` |
| Combos | `GET/POST /combos`, `GET/PATCH/DELETE /combos/:id` |
| Customers | `GET /customers`, `GET/PATCH/DELETE /customers/:id` |
| Employees | `GET/POST /employees`, `GET/PATCH/DELETE /employees/:id` |
| Bookings | `GET /bookings`, `GET /bookings/:id`, `POST /bookings/:id/cancel` |
| Tickets | `GET /tickets`, `GET /tickets/:id`, `POST /tickets/:id/check-in` |
| Audit logs | `GET /audit-logs`, `GET /audit-logs/activities` |
| Settings | `GET /settings`, `PATCH /settings` |
| Reports | `GET /reports/analytics?from=&to=&branchId=&movieId=&format=&status=` |
| Pricing writes | `POST /seat-prices`, `DELETE /seat-prices/:format/:seatType` |

Two existing Core details to reconcile before wiring writes:

1. **Combos** are marked READY in `core-api.md`, but `/combos` is not mounted in
   `services/core/src/app.ts`; verify the route before implementing.
2. **Pricing creates/deletes** are unsupported by the current adapter. Core
   currently exposes list/get/update; the adapter rejects create/remove.

---

## 5. Adding a domain to the HTTP adapter

1. Add the Core response DTO and a `mapX(dto): X` function in `http.ts`.
2. Replace the stub in `createHttpAdminApi()` with a `CrudResource<X>` that
   calls `request`, `requestPage`, or `requestAll`.
3. Map Core fields to the UI DTO. Derive display fields (`genres`, `branch`,
   `capacity`) in the adapter, not in pages.
4. Add the domain to `hydrate.ts` if the seeded screens should refresh in place.
5. Update the status table in this document.

Keep the adapter tolerant of missing optional fields; pages render empty
strings and zeroes, not crashes.

---

## 6. Checks

```bash
npm run typecheck -w apps/web
npm run build -w apps/web
npx eslint apps/web
npm run format:check
```
