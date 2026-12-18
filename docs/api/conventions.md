# API Conventions v1

**Proposed Standard · REST API · JSON · Version 1**

| Property | Value |
|---|---|
| Document | API Conventions |
| Version | 1.0.0 |
| Status | Proposed |
| Scope | Core, Payment, Notification |
| Architecture | Service-Oriented Architecture (SOA) |
| Protocol | HTTP / REST |
| Data Format | JSON |
| Specification | OpenAPI 3.1 |

---

# 1. General Principles

## 1.1. Objectives

API Conventions v1 defines a shared communication standard for all backend services.

The objectives are:

- Ensure consistency across Core, Payment and Notification.
- Allow backend developers to implement services independently.
- Provide a predictable interface for frontend integration.
- Standardize request, response, error handling and data representation.
- Establish common authentication and authorization requirements.
- Support API documentation and integration testing.

**Design principle:**

Standardize external contracts, not internal implementations.

Each service may independently organize its modules, layers, database access and business logic, provided that its external API follows this standard.

## 1.2. General Standards

| Convention | Standard |
|---|---|
| Architecture | RESTful API |
| Data format | JSON |
| Encoding | UTF-8 |
| API version | `/api/v1` |
| URL naming | kebab-case |
| JSON properties | camelCase |
| HTTP methods | GET, POST, PATCH, DELETE |
| Date/time | ISO 8601, UTC |
| Authentication | JWT Bearer |
| Content-Type | application/json |
| API documentation | OpenAPI 3.1 |

`PUT` may be used when an endpoint genuinely supports complete resource replacement. It is not necessary to implement it for every resource.

## 1.3. Service Base URLs

Development environment:

| Service | Base URL |
|---|---|
| Core | `http://localhost:3000/api/v1` |
| Payment | `http://localhost:3001/api/v1` |
| Notification | `http://localhost:3002/api/v1` |

Each service owns its API version independently. All three initially expose `/api/v1`.

Health endpoints are exceptions to the version prefix:

- `/health`
- `/ready`

Production must use HTTPS.

---

# 2. URL & Resource Naming

## 2.1. Naming Conventions

Resource URLs must follow these rules:

1. Use nouns rather than verbs.
2. Use plural resource names.
3. Use kebab-case.
4. Use nested resources when the parent-child relationship is meaningful.
5. Use resource identifiers in path parameters.

Examples:

```http
GET    /api/v1/movies
GET    /api/v1/movies/:movieId
POST   /api/v1/movies
PATCH  /api/v1/movies/:movieId
DELETE /api/v1/movies/:movieId

GET    /api/v1/cinemas/:cinemaId/auditoriums

GET    /api/v1/showtimes/:showtimeId/seats

GET    /api/v1/bookings/:bookingId/tickets
```

Avoid:

```http
GET  /api/v1/getMovies
POST /api/v1/createMovie
POST /api/v1/deleteMovie/123
```

## 2.2. Nested Resources

Nested resources should be used when they clarify ownership or relationships.

Examples:

```http
GET /api/v1/cinemas/:cinemaId/auditoriums

GET /api/v1/auditoriums/:auditoriumId/seats

GET /api/v1/showtimes/:showtimeId/seats

GET /api/v1/bookings/:bookingId/tickets
```

Avoid unnecessarily deep nesting.

For example, prefer:

```http
GET /api/v1/showtimes/:showtimeId/seats
```

Instead of:

```http
GET /api/v1/cinemas/:cinemaId/auditoriums/:auditoriumId/showtimes/:showtimeId/seats
```

The backend must validate the relationships between supplied identifiers.

## 2.3. Action-based Endpoints

Some business operations cannot be naturally represented as CRUD operations.

Action endpoints are allowed when they represent explicit commands or business state transitions.

Examples:

```http
POST /api/v1/auth/login
POST /api/v1/auth/logout
POST /api/v1/auth/refresh

POST /api/v1/bookings/:bookingId/cancel
POST /api/v1/bookings/:bookingId/confirm

POST /api/v1/tickets/:ticketId/check-in

POST /api/v1/payments/:paymentId/refund
```

Use action endpoints only when appropriate.

Do not create action endpoints for ordinary resource operations that can be represented using standard HTTP methods.

---

# 3. HTTP Methods & Status Codes

## 3.1. HTTP Methods

| Method | Meaning | Typical Success |
|---|---|---|
| GET | Retrieve resource | 200 OK |
| POST | Create resource or execute command | 201, 200, 202 |
| PATCH | Partially update resource | 200 OK |
| PUT | Completely replace resource | 200, 204 |
| DELETE | Delete resource | 204 No Content |

Rules:

- GET must not modify application state.
- POST creates resources or executes commands.
- PATCH modifies selected resource properties.
- PUT replaces the complete resource representation.
- DELETE removes or deactivates a resource according to its defined semantics.

Do not use GET for business state transitions.

## 3.2. Standard HTTP Status Codes

| Status | Name | Usage |
|---|---|---|
| 200 | OK | Successful request |
| 201 | Created | Resource successfully created |
| 202 | Accepted | Request accepted for asynchronous processing |
| 204 | No Content | Successful request without response body |
| 400 | Bad Request | Malformed or structurally invalid request |
| 401 | Unauthorized | Missing or invalid authentication |
| 403 | Forbidden | Authenticated user lacks permission |
| 404 | Not Found | Resource does not exist or is intentionally concealed |
| 409 | Conflict | Resource state or data conflict |
| 413 | Content Too Large | Request body exceeds allowed size |
| 422 | Unprocessable Content | Request is structurally valid but fails semantic validation |
| 429 | Too Many Requests | Rate limit exceeded |
| 500 | Internal Server Error | Unexpected server error |
| 502 | Bad Gateway | Invalid response from an upstream provider |
| 503 | Service Unavailable | Service temporarily unavailable |
| 504 | Gateway Timeout | Upstream service request timed out |

## 3.3. Status Code Guidelines

Wait for the database transaction to commit before acknowledging a write. For
asynchronous commands, return `202 Accepted` after the request has been durably
recorded for processing. The response represents acceptance of the request.

Examples:

| Scenario | Status |
|---|---|
| Movie successfully created | 201 |
| Login successful | 200 |
| Invalid JSON syntax | 400 |
| Missing or expired access token | 401 |
| User lacks Cinema management permission | 403 |
| Showtime does not exist | 404 |
| Collection query matches no records | 200 with empty `data` array |
| No route matches the HTTP method and path | 404 with `ROUTE_NOT_FOUND` |
| Resource belongs to another user and must be concealed | 404 |
| Seat already reserved | 409 |
| Duplicate idempotency key with different payload | 409 |
| Invalid movie duration | 422 |
| Auditorium schedule conflict | 409 |
| Login rate limit exceeded | 429 |
| Request body too large | 413 |
| Payment provider unavailable | 502 or 503, depending on the failure |

### Validation Status Rules

Use:

**400 Bad Request**

- Invalid JSON syntax.
- Invalid request structure.
- Invalid query parameter format.
- Invalid path parameter format.

**422 Unprocessable Content**

- Negative movie duration.
- Invalid business values.
- Data that violates semantic validation rules.

**409 Conflict**

- Showtime overlap.
- Seat already reserved.
- Invalid resource state transition.
- Duplicate transaction or conflicting operation.

The same situation must not produce different status codes across services without a documented reason.

---

# 4. Response Format

All services must follow a common response envelope.

## 4.1. Success Response

Standard structure:

```json
{
  "success": true,
  "data": {},
  "meta": null
}
```

| Field | Type | Description |
|---|---|---|
| success | boolean | Always true |
| data | object/array/primitive/null | Response payload |
| meta | object/null | Additional metadata |

Rules:

- `success` must always be `true`.
- `data` must always be present.
- `meta` must always be present, defaulting to `null`.
- Resource-specific properties belong inside `data`.
- A 204 response must not contain a response body.

### Single Resource

```json
{
  "success": true,
  "data": {
    "id": "movie-001",
    "title": "Interstellar",
    "duration": 169
  },
  "meta": null
}
```

### Collection

```json
{
  "success": true,
  "data": [
    {
      "id": "movie-001",
      "title": "Interstellar"
    },
    {
      "id": "movie-002",
      "title": "Inception"
    }
  ],
  "meta": {
    "pagination": {
      "page": 1,
      "limit": 20,
      "totalItems": 45,
      "totalPages": 3
    }
  }
}
```

### Resource Created

For successful resource creation, return `201 Created`.

When appropriate, include the resource URL in the `Location` response header.

```http
HTTP/1.1 201 Created
Location: /api/v1/movies/movie-001
```

## 4.2. Error Response

All services must use the same error envelope.

```json
{
  "success": false,
  "error": {
    "code": "VALIDATION_ERROR",
    "message": "The request contains invalid data.",
    "details": [
      {
        "field": "title",
        "message": "Title is required."
      }
    ]
  },
  "meta": {
    "requestId": "req-abc123"
  }
}
```

| Field | Description |
|---|---|
| success | Always false |
| error.code | Stable machine-readable error code |
| error.message | Human-readable general message |
| error.details | Additional validation or error information |
| meta.requestId | Request identifier |

Rules:

- `error.code` must be stable.
- `error.message` must not be used for frontend business logic.
- `error.details` must be `null` when no additional details exist.
- `meta.requestId` must be included.
- Never expose stack traces, SQL queries or internal infrastructure details.

## 4.3. Error Code Naming

Use `UPPER_SNAKE_CASE`.

Common codes:

| Error Code | Meaning |
|---|---|
| VALIDATION_ERROR | Validation failed |
| RESOURCE_NOT_FOUND | Resource does not exist or is intentionally concealed |
| ROUTE_NOT_FOUND | No route matches the HTTP method and path |
| DUPLICATE_RESOURCE | Duplicate resource |
| UNAUTHORIZED | Authentication required or invalid |
| FORBIDDEN | Insufficient permission |
| INVALID_CREDENTIALS | Invalid login credentials |
| TOKEN_EXPIRED | Access token expired |
| TOKEN_REVOKED | Token has been revoked |
| INVALID_REFRESH_TOKEN | Invalid refresh token |
| SEAT_ALREADY_RESERVED | Seat already reserved |
| SHOWTIME_CONFLICT | Conflicting showtime |
| BOOKING_EXPIRED | Booking expired |
| BOOKING_ACCESS_DENIED | Booking access denied |
| PAYMENT_FAILED | Payment failed |
| IDEMPOTENCY_CONFLICT | Idempotency key reused with different payload |
| RATE_LIMIT_EXCEEDED | Rate limit exceeded |
| INTERNAL_ERROR | Unexpected internal error |

Services may define additional domain-specific codes.

However:

1. Existing common codes must retain their original meaning.
2. The same code must never represent different errors.
3. New codes must be documented in the service's OpenAPI specification.

## 4.4. Frontend Error Handling

Frontend must rely on:

- HTTP status code.
- `error.code`.
- `error.details`.

Example:

```javascript
if (error.code === "SEAT_ALREADY_RESERVED") {
  // Refresh seat availability.
}

if (error.code === "TOKEN_EXPIRED") {
  // Attempt token refresh.
}

if (error.code === "FORBIDDEN") {
  // Display permission error.
}
```

Do not rely on matching `error.message` strings.

---

# 5. Pagination, Filtering & Sorting

All collection endpoints should support pagination where appropriate.

## 5.1. Pagination

Use `page` and `limit`.

```http
GET /api/v1/movies?page=1&limit=20
```

| Parameter | Default | Constraint |
|---|---|---|
| page | 1 | Integer ≥ 1 |
| limit | 20 | Integer 1–100 |

Maximum limit: 100.

Invalid pagination values must be rejected consistently.

Response:

```json
{
  "success": true,
  "data": [],
  "meta": {
    "pagination": {
      "page": 1,
      "limit": 20,
      "totalItems": 120,
      "totalPages": 6
    }
  }
}
```

## 5.2. Filtering

Use query parameters named after resource properties.

Examples:

```http
GET /api/v1/movies?genreId=genre-01&status=now-showing

GET /api/v1/cinemas?city=Ho%20Chi%20Minh

GET /api/v1/showtimes?cinemaId=cinema-01&date=2026-12-01
```

## 5.3. Searching

Use `search` for general search.

```http
GET /api/v1/movies?search=interstellar
```

For domain-specific search behavior, individual endpoints may define additional parameters.

## 5.4. Sorting

Use:

- `sortBy`
- `sortOrder`

Example:

```http
GET /api/v1/movies?sortBy=releaseDate&sortOrder=desc
```

Allowed values:

```text
sortOrder = asc | desc
```

Rules:

- Backend must whitelist sortable fields.
- Never insert raw client input into SQL ordering expressions.
- Default sorting must be documented.
- Invalid sort fields must be rejected.

---

# 6. Request Body & Data Types

## 6.1. JSON Naming

Use camelCase.

Correct:

```json
{
  "movieId": "movie-001",
  "startTime": "2026-12-01T12:00:00Z",
  "ticketPrice": 85000
}
```

Avoid:

```json
{
  "movie_id": "movie-001",
  "StartTime": "2026-12-01T12:00:00Z"
}
```

## 6.2. ID Representation

All identifiers must be represented as strings in API contracts.

```json
{
  "id": "550e8400-e29b-41d4-a716-446655440000"
}
```

Rules:

- UUID is the recommended identifier format.
- Frontend must not depend on internal database ID types.
- Service-specific internal identifiers may differ.
- Resource ownership must be validated by the owning service.

## 6.3. Date & Time

Use ISO 8601.

### Timestamp

```json
{
  "startTime": "2026-12-01T12:00:00Z"
}
```

Rules:

- All timestamps exchanged between services use UTC.
- All stored timestamps must have an unambiguous timezone.
- Never send timestamps without timezone information.
- Frontend converts timestamps for display.

### Date-only

```json
{
  "showDate": "2026-12-01"
}
```

Format:

```text
YYYY-MM-DD
```

Date-only values must not be automatically converted into UTC timestamps.

### Cinema Timezone

The system uses:

```text
Asia/Ho_Chi_Minh
```

for user-facing date and time display.

Cinema scheduling is based on the Cinema's local calendar date.

Example:

```http
GET /api/v1/showtimes?date=2026-12-01
```

The backend must interpret the requested date using the Cinema's timezone, then perform the appropriate UTC range query.

## 6.4. Money

Never use floating-point numbers to represent money.

For this project:

| Property | Standard |
|---|---|
| Currency | VND |
| JSON representation | Integer |
| Decimal precision | 0 |

Example:

```json
{
  "unitPrice": 85000,
  "totalAmount": 170000,
  "currency": "VND"
}
```

Rules:

- No thousand separators in JSON.
- No currency symbols in JSON numeric fields.
- Frontend formats values using `Intl.NumberFormat`.
- Payment calculations must use integer arithmetic.

## 6.5. PATCH Semantics

All services must follow the same partial update semantics.

| Request field | Meaning |
|---|---|
| Field omitted | Keep existing value |
| Field provided with value | Update value |
| Field provided as null | Set to null, if nullable |
| Unknown field | Reject request |

Example:

```http
PATCH /api/v1/movies/movie-001
```

```json
{
  "description": "Updated description."
}
```

Only the description is updated.

For non-nullable fields, explicitly passing `null` must fail validation.

---

# 7. Authentication

## 7.1. Authentication Overview

The system uses JWT access tokens and refresh tokens.

Two token types must be distinguished:

| Token | Purpose | Transport |
|---|---|---|
| Access Token | Authenticate API requests | Authorization Bearer |
| Refresh Token | Obtain new access token | HttpOnly Cookie |

## 7.2. Access Token

Requirements:

| Property | Standard |
|---|---|
| Format | JWT |
| Expiration | 15 minutes |
| Storage | Frontend memory only |
| Signing key | Environment variable |
| Minimum signing key length | 32 bytes |
| Algorithm | Explicitly configured allowlist |

The backend must validate:

- Signature.
- Issuer (`iss`).
- Audience (`aud`).
- Expiration (`exp`).
- Allowed signing algorithm.

Example:

```http
GET /api/v1/bookings
Authorization: Bearer <access-token>
```

Do not send access tokens through URLs or query parameters.

## 7.3. Refresh Token

Refresh tokens must be cryptographically random opaque tokens.

Requirements:

- Store only hashed refresh tokens in the database.
- Use HttpOnly cookies.
- Use Secure cookies in production.
- Use `SameSite=Strict`.
- Restrict cookie Path to the required authentication endpoints.
- Implement refresh token rotation.
- Detect refresh token reuse.
- Revoke the entire token family when reuse is detected.
- Revoke relevant sessions on logout, password change or account suspension.

Cookie example:

```http
Set-Cookie: refreshToken=<opaque-token>;
HttpOnly;
Secure;
SameSite=Strict;
Path=/api/v1/auth;
```

The exact cookie configuration must be consistent with the deployment topology.

## 7.4. Authentication Endpoints

Suggested contract:

```http
POST /api/v1/auth/register
POST /api/v1/auth/login
POST /api/v1/auth/logout
POST /api/v1/auth/refresh
POST /api/v1/auth/verify-email
```

Login response:

```json
{
  "success": true,
  "data": {
    "accessToken": "<access-token>",
    "tokenType": "Bearer",
    "expiresIn": 900
  },
  "meta": null
}
```

The refresh token is delivered through the HttpOnly cookie, not returned as a JavaScript-readable response property.

Logout must revoke the relevant refresh token family and clear the cookie.

## 7.5. CSRF Protection

API requests authenticated using the Authorization header are not automatically vulnerable to cookie-based CSRF.

However, endpoints using refresh cookies must implement CSRF protection.

Required measures:

- Validate the `Origin` header against allowed origins.
- Use the configured SameSite policy.
- Restrict credentialed CORS.
- Reject requests from untrusted origins.

In particular:

```text
/auth/refresh
/auth/logout
```

must apply these checks.

---

# 8. Authorization

## 8.1. General Principles

Authentication answers:

Who are you?

Authorization answers:

What are you allowed to do?

Rules:

- Backend is the authority for all access decisions.
- Frontend permission checks are for UX only.
- Protected endpoints must validate permissions.
- Resource ownership must be checked.
- Cinema scope must be enforced on relevant operations.

## 8.2. Standard Roles

| Role | Access Scope |
|---|---|
| Guest | Public resources and verified guest booking operations |
| Customer | Own profile and own bookings |
| Staff | Assigned Cinema operations and check-in |
| Manager | Assigned Cinema management and reporting |
| Admin | Entire system |

## 8.3. Cinema Scope

Manager and Staff permissions must be limited to their assigned Cinema.

Example:

A Manager assigned to Cinema A must not be able to:

- Modify Cinema B's showtimes.
- View Cinema B's bookings.
- Check in tickets belonging to Cinema B.
- Access Cinema B's reports.

The backend must enforce Cinema scope independently of the frontend.

Suggested authorization concepts:

```text
authenticate
authorize(permission)
scopeToCinema(cinemaId)
verifyResourceOwnership(resource)
```

These are conceptual responsibilities, not mandatory middleware names.

## 8.4. IDOR Protection

All resource access must validate ownership and scope.

Examples:

- Customer can only access their own bookings.
- Staff can only access bookings within their assigned Cinema.
- Manager can only manage their assigned Cinema.
- Admin can access resources system-wide.

Return `404 Not Found` when a resource is concealed because it belongs to another user or falls outside the permitted scope.

Do not rely on unpredictable IDs as an authorization mechanism.

## 8.5. Guest Access

Guest checkout is a required feature.

Public endpoints do not require JWT authentication where explicitly permitted.

| Endpoint Category | Authentication |
|---|---|
| Movie catalog | Not required |
| Cinema listing | Not required |
| Showtime listing | Not required |
| Seat availability | Not required |
| Guest booking creation | Not required |
| Guest booking lookup | Booking verification required |
| Customer profile | Required |
| Customer booking history | Required |
| Administration | Required |
| Staff check-in | Required |

Guest booking access must use a secure verification mechanism.

Booking code alone must not be treated as sufficient authorization if it is predictable or can be enumerated.

The booking lookup and cancellation endpoints must apply rate limiting and ownership verification.

---

# 9. Validation & Error Handling

## 9.1. Request Validation

Every backend service must validate incoming data.

The project standard is:

- Zod 4.
- Shared frontend/backend schemas where appropriate.
- `zod-to-openapi` for OpenAPI 3.1 generation.

Validation must be performed on the server even if frontend validation already exists.

Rules:

- Validate path parameters.
- Validate query parameters.
- Validate request bodies.
- Reject unknown properties.
- Validate data types and semantic constraints.
- Do not trust client-supplied ownership or permission fields.

## 9.2. Validation Error Example

Request:

```json
{
  "title": "Interstellar",
  "duration": -10
}
```

Response:

```http
HTTP/1.1 422 Unprocessable Content
```

```json
{
  "success": false,
  "error": {
    "code": "VALIDATION_ERROR",
    "message": "Invalid movie data.",
    "details": [
      {
        "field": "duration",
        "message": "Duration must be a positive integer."
      }
    ]
  },
  "meta": {
    "requestId": "req-001"
  }
}
```

## 9.3. Business Validation

Business rules must be enforced by the backend and, where appropriate, database constraints.

Examples:

- Showtime must not overlap with another showtime in the same Auditorium.
- Seat must belong to the Auditorium assigned to the Showtime.
- Booking must not contain invalid seat assignments.
- Payment must not be processed twice.
- Ticket must not be checked in more than once.

Business errors must use appropriate HTTP status codes and stable error codes.

## 9.4. Response Data Exposure

Response DTOs must expose only permitted fields.

Never expose:

```text
password
passwordHash
refreshToken
tokenHash
privateSigningKey
apiKey
internalDatabaseDetails
```

Error responses must never include:

- SQL statements.
- Stack traces.
- Database connection strings.
- Secret values.
- Internal provider credentials.

---

# 10. Idempotency & Concurrency

## 10.1. Idempotency

Idempotency is required for operations that may create duplicate transactions or financial effects.

Use the `Idempotency-Key` header.

Example:

```http
POST /api/v1/payments
Authorization: Bearer <access-token>
Idempotency-Key: 7f9d3a5c-unique-request-id
Content-Type: application/json
```

Recommended applications:

- Booking creation.
- Payment creation.
- Refund.
- Other operations with financial or duplicate execution risks.

### Idempotency Rules

| Scenario | Expected Behavior |
|---|---|
| Same key + same payload | Return original result |
| Same key + different payload | Return 409 Conflict |
| First request | Execute and record result |
| Concurrent requests with same key | Only one execution |
| Retry after network failure | Do not create another transaction |

The idempotency record must be persisted atomically with the operation or coordinated through a reliable transaction strategy.

Each service must define an appropriate retention period.

## 10.2. Concurrency

Backend and database must protect data integrity under concurrent requests.

Examples:

- Two customers attempt to reserve the same seat.
- Two administrators update the same Showtime.
- Two webhook requests attempt to update the same Payment.
- Multiple requests attempt to check in the same Ticket.

Rules:

- Do not rely exclusively on frontend state.
- Use database constraints, transactions or locking where appropriate.
- Validate state transitions on the server.
- Ensure duplicate operations cannot corrupt business data.

The API must return consistent conflict errors when an operation cannot be completed because of concurrent changes.

---

# 11. Service-to-Service Security

## 11.1. General Principles

Each service must authenticate requests originating from other services or trusted integrations.

User authentication and service authentication are separate mechanisms.

Do not use customer access tokens as a replacement for service credentials.

The project requires three mechanisms:

1. API Key.
2. HMAC Signature.
3. Service Token.

## 11.2. API Key

API keys are used for trusted integrations where appropriate.

Requirements:

- Store keys in environment variables or secret management.
- Never commit keys to Git.
- Compare secrets using constant-time comparison.
- Use separate credentials for different environments.
- Support key rotation.

Example:

```http
X-API-Key: <service-api-key>
```

## 11.3. Service Token

Internal service authentication uses signed JWT service tokens.

Required signing algorithm:

```text
EdDSA / Ed25519
```

Requirements:

- Expiration: maximum 60 seconds.
- Validate issuer.
- Validate audience.
- Validate scope.
- Validate signature.
- Use environment-specific signing keys.

Example claims:

```json
{
  "iss": "core-service",
  "aud": "payment-service",
  "scope": [
    "payments:create"
  ],
  "iat": 1796100000,
  "exp": 1796100060
}
```

Example request:

```http
POST /api/v1/payments
Authorization: Bearer <service-token>
```

The receiving service must verify that the token is intended for it and contains the required permission.

## 11.4. HMAC Signature

HMAC is used to verify webhook authenticity.

Required information:

- Event identifier.
- Timestamp.
- Signature.
- Original request payload.

Example:

```http
POST /api/v1/webhooks/payment-provider
X-Webhook-Timestamp: 1796100000
X-Webhook-Event-Id: evt-001
X-Webhook-Signature: <hmac-signature>
```

Requirements:

1. Validate the timestamp.
2. Reject requests older than 5 minutes.
3. Verify HMAC against the raw request body using the agreed signing format.
4. Compare signatures safely.
5. Reject invalid signatures with 401.
6. Reject duplicate event processing.
7. Persist event processing state reliably.

The exact signature format, character encoding and canonical payload must be documented by the webhook producer and consumer.

---

# 12. Inter-service Communication

## 12.1. Service Ownership

Each service owns its data.

| Service | Source of Truth |
|---|---|
| Core | Booking, Ticket, Cinema, Movie, Showtime and other core business data |
| Payment | Payment and Transaction |
| Notification | Notification and Delivery History |

Rules:

- Core must not directly access Payment Database.
- Payment must not directly access Core Database.
- Notification must not directly access Core or Payment Database.
- Services communicate through defined contracts.

## 12.2. Synchronous Communication

Use REST API when the caller needs an immediate result.

Example:

```text
Core
  |
  | Create Payment Request
  v
Payment
  |
  | Payment Response
  v
Core
```

Internal service requests must use appropriate service authentication.

Each service must define:

- Connection timeout.
- Request timeout.
- Error handling.
- Retry policy.
- Authentication requirements.

Do not retry non-idempotent operations without an idempotency mechanism.

## 12.3. Asynchronous Communication

Events may be used when services do not require an immediate response.

Example:

```text
Payment
   |
   | PaymentSucceeded
   v
Core
   |
   | BookingConfirmed
   v
Notification
```

The event broker is not a mandatory dependency of the initial implementation.

REST remains the required communication foundation.

## 12.4. Event Naming

Use PascalCase.

Examples:

```text
PaymentSucceeded
PaymentFailed
BookingConfirmed
BookingExpired
TicketIssued
```

Events must represent facts that have already happened, not commands.

## 12.5. Event Envelope

When events are implemented, use a common structure:

```json
{
  "eventId": "event-001",
  "eventType": "PaymentSucceeded",
  "occurredAt": "2026-12-01T12:00:00Z",
  "source": "payment-service",
  "correlationId": "booking-flow-001",
  "data": {
    "paymentId": "payment-001",
    "bookingId": "booking-001",
    "amount": 170000,
    "currency": "VND"
  }
}
```

Rules:

- `eventId` must be unique.
- `eventType` must be stable.
- `occurredAt` must use UTC.
- Events must be immutable after publication.
- Consumers must tolerate duplicate delivery.
- Events must be authenticated.
- Consumers must handle retries and failures.

The event envelope is a shared convention, not a requirement to implement Kafka, RabbitMQ or another message broker in Startup Phase.

---

# 13. Security & Operational Conventions

## 13.1. General Security

All services must:

- Use HTTPS in production.
- Validate all external inputs.
- Use parameterized database queries.
- Apply request body size limits.
- Apply rate limiting.
- Restrict CORS origins.
- Avoid exposing internal errors.
- Avoid logging secrets.
- Store secrets outside source code.

## 13.2. CORS

CORS must use explicitly configured allowed origins.

Rules:

- Do not use `*` with credentialed requests.
- Configure frontend development and production origins separately.
- Allow only required HTTP methods and headers.
- Handle preflight requests correctly.

## 13.3. Rate Limiting

Rate limiting must apply globally and to sensitive endpoints.

Important targets:

- Login.
- Registration.
- Email verification.
- Password recovery.
- Refresh token.
- Guest booking lookup.
- Seat reservation.
- Ticket check-in.
- Webhook endpoints, with provider-specific considerations.

Return:

```http
HTTP/1.1 429 Too Many Requests
```

## 13.4. Request Size Limits

Each service must define request body size limits.

Oversized requests must return:

```http
HTTP/1.1 413 Content Too Large
```

File upload limits, if introduced, must be documented separately.

## 13.5. Request ID

Use the following header:

```http
X-Request-ID: req-abc123
```

Rules:

- Accept a valid incoming request ID.
- Generate one when missing.
- Propagate it to downstream service requests.
- Include it in logs.
- Include it in error response metadata.

Request IDs must not be used as authentication credentials.

## 13.6. Correlation ID

For workflows involving multiple services, use:

```http
X-Correlation-ID: booking-flow-001
```

Distinction:

| Identifier | Purpose |
|---|---|
| Request ID | Identifies an individual request |
| Correlation ID | Connects requests belonging to the same business workflow |

Correlation IDs should be propagated through service-to-service requests and events.

## 13.7. Logging

The project uses:

```text
pino
pino-http
```

Logs must:

- Use structured JSON.
- Include timestamp.
- Include service name.
- Include request ID.
- Include correlation ID where available.
- Include appropriate severity.
- Avoid sensitive data.

Never log:

- Passwords.
- Access tokens.
- Refresh tokens.
- API keys.
- Private signing keys.
- Sensitive payment information.

## 13.8. Cache Control

Sensitive personal and authentication data must not be stored in shared caches.

Use appropriate headers, especially:

```http
Cache-Control: no-store
```

for authentication responses and sensitive personal information.

Public movie and cinema catalog data may use caching when appropriate.

## 13.9. Health Checks

Every service must provide:

```http
GET /health
GET /ready
```

`/health`:

Checks whether the service process is alive.

`/ready`:

Checks whether the service is ready to receive requests, including required dependencies.

Example:

```json
{
  "status": "ok",
  "service": "core-service"
}
```

Health endpoints must not expose credentials or sensitive infrastructure information.

---

# 14. API Documentation

## 14.1. OpenAPI Specification

Every service must maintain its own OpenAPI specification.

Required version:

```text
OpenAPI 3.1
```

Documentation endpoints:

| Service | Documentation |
|---|---|
| Core | `/api-docs` |
| Payment | `/api-docs` |
| Notification | `/api-docs` |

## 14.2. Documentation Requirements

Each endpoint must document:

- HTTP method.
- URL path.
- Description.
- Authentication requirements.
- Required permissions.
- Path parameters.
- Query parameters.
- Request body.
- Success responses.
- Error responses.
- Example requests.
- Example responses.

## 14.3. Automatic Documentation Generation

The project uses:

- Zod 4.
- zod-to-openapi.
- swagger-ui-express.
- Redocly CLI.

The API specification should be generated from validation schemas wherever practical.

The specification must remain synchronized with the actual implementation.

Do not maintain two unrelated sources of truth for request validation and API documentation.

## 14.4. API Contract Ownership

Each service owner is responsible for maintaining the OpenAPI specification of their service.

Other developers should be able to integrate with the service using the specification without needing to inspect its internal source code.

---

# 15. Project-wide API Contract Checklist

Every newly implemented endpoint must be reviewed against this checklist.

## Endpoint Design

- [ ] Correct HTTP method.
- [ ] URL follows resource naming conventions.
- [ ] URL uses kebab-case.
- [ ] JSON properties use camelCase.
- [ ] API version prefix is present where applicable.

## Request

- [ ] Request body and parameters are documented.
- [ ] Backend validation is implemented.
- [ ] Date/time representation follows the standard.
- [ ] Money representation follows the standard.
- [ ] Unknown properties are handled consistently.

## Response

- [ ] Success response follows the standard envelope.
- [ ] Error response follows the standard envelope.
- [ ] HTTP status codes are appropriate.
- [ ] Error codes are stable and documented.
- [ ] No sensitive information is exposed.

## Security

- [ ] Authentication requirement is defined.
- [ ] Authorization requirement is defined.
- [ ] Resource ownership is validated.
- [ ] Cinema scope is enforced where applicable.
- [ ] Rate limiting is applied where appropriate.

## Integration

- [ ] OpenAPI documentation is updated.
- [ ] Request ID and logging are supported.
- [ ] Example request and response are provided.
- [ ] Idempotency is implemented where required.
- [ ] Service-to-service authentication is applied where required.

---

# 16. Reference API Example

This section demonstrates how the conventions should be applied.

## 16.1. Create Movie

**Endpoint**

```http
POST /api/v1/movies
```

**Headers**

```http
Authorization: Bearer <access-token>
Content-Type: application/json
X-Request-ID: req-001
```

**Request Body**

```json
{
  "title": "Interstellar",
  "description": "A science fiction film.",
  "duration": 169,
  "releaseDate": "2026-12-01",
  "genreIds": [
    "genre-001",
    "genre-002"
  ]
}
```

**Success Response — 201 Created**

```json
{
  "success": true,
  "data": {
    "id": "movie-001",
    "title": "Interstellar",
    "description": "A science fiction film.",
    "duration": 169,
    "releaseDate": "2026-12-01",
    "genreIds": [
      "genre-001",
      "genre-002"
    ],
    "createdAt": "2026-11-30T10:00:00Z",
    "updatedAt": "2026-11-30T10:00:00Z"
  },
  "meta": null
}
```

**Validation Error — 422**

```json
{
  "success": false,
  "error": {
    "code": "VALIDATION_ERROR",
    "message": "Invalid movie data.",
    "details": [
      {
        "field": "duration",
        "message": "Duration must be a positive integer."
      }
    ]
  },
  "meta": {
    "requestId": "req-001"
  }
}
```

---

# 17. Shared Standards & Extension Policy

## 17.1. Mandatory Shared Standards

The following conventions are mandatory across all services:

| Category | Standard |
|---|---|
| Architecture | REST API |
| API Version | `/api/v1` |
| URL Naming | Plural kebab-case |
| JSON Naming | camelCase |
| Response | Standard success/error envelope |
| HTTP Status | Standard status code mapping |
| Pagination | `page`, `limit` |
| Date/Time | ISO 8601 UTC |
| Money | Integer VND |
| Authentication | JWT access token |
| Refresh Token | Rotating opaque token |
| Authorization | RBAC and resource scope |
| Validation | Server-side validation |
| Service Security | API key, HMAC, service token |
| Idempotency | Required for applicable operations |
| Logging | Structured JSON and request ID |
| Documentation | OpenAPI 3.1 |

## 17.2. Service-specific Extensions

Each service may extend the standard when necessary.

Examples:

- Core may define cinema-specific error codes.
- Payment may define transaction-specific error codes.
- Notification may define delivery-specific error codes.

Extensions must not contradict shared conventions.

## 17.3. Change Management

Changes affecting shared API conventions must be discussed and agreed upon by the team.

A change must document:

- What is changing.
- Why it is necessary.
- Which services are affected.
- Whether frontend integration is affected.
- Whether backward compatibility is maintained.

Do not silently change shared response formats, authentication mechanisms or error code meanings.

---
## Optional Extensions

The following are not mandatory dependencies for the initial implementation:

- Kafka or RabbitMQ.
- Dedicated API Gateway.
- Distributed tracing platform.
- WebSocket-based seat updates.
- Automated contract testing platform.
- Real payment gateway integration.

These may be introduced when they provide sufficient value and fit the available project time.

---

# Final Agreement

API Conventions v1 is the shared external communication standard for Core, Payment and Notification.

All four team members must follow the same API contract conventions.

However, each service owner retains autonomy over:

- Internal architecture.
- Module organization.
- Database implementation.
- Business logic.
- Internal service interfaces.
- Framework and library choices within project constraints.

**The objective is consistent integration without unnecessary implementation coupling.**

Core, Payment and Notification may evolve independently as long as their external contracts remain compatible with the shared standard.
