# 25 — Error Handling Documentation

## 25.1 Session API Error Handling

No custom global exception filter is registered (`apps/backend/src/common/filters/` exists as a directory but is currently empty — no filter class has been added there). Error handling relies entirely on NestJS's built-in exception system:

- Services throw NestJS's built-in `HttpException` subclasses directly — `BadRequestException`, `NotFoundException`, `ConflictException`, `UnauthorizedException`, `ForbiddenException` — with a message string (e.g. `throw new BadRequestException('NOT_ENOUGH_BALANCE')` in `WalletService.transfer`).
- Nest's default exception layer converts these into the framework's standard JSON error shape: `{ statusCode, message, error }`.
- The global `ValidationPipe` (`whitelist: true, forbidNonWhitelisted: true, transform: true`) throws its own `BadRequestException` automatically when a DTO fails `class-validator` constraints — this is the source of most `400` responses and is not hand-written per-endpoint.
- Uncaught, non-`HttpException` errors (a genuine bug — e.g. a null-pointer) fall through to Nest's default handler, which returns a generic `500 Internal Server Error` and logs the stack trace to stdout (§20.1) — no custom `500` message is ever surfaced to the client, avoiding accidental leakage of internal detail.

Every specific error code referenced across this documentation package (`NOT_ENOUGH_BALANCE`, `MAX_PRICE_EXCEEDED`, `TOO_MANY_ACTIVE_RENTALS`, `TRANSFERS_DISABLED`, `CANNOT_TRANSFER_TO_SELF`, `ACCESS_READY`, etc.) is the literal `message` string thrown at the point of failure in the relevant service — see `09-api-documentation.md` for the full per-endpoint error list and `03-business-logic.md` for the business rule each one enforces.

## 25.2 Legacy API Error Handling

The legacy API (`LegacyApiController`, sms-activate-compatible) does **not** use HTTP status codes for business errors the way the session API does — it always returns `200 OK` with a plain-text body encoding the outcome, per the third-party protocol it mimics (BR-070/BR-071, `09-api-documentation.md` API-060). Examples: `BAD_SERVICE`, `NO_BALANCE`, `MAX_PRICE_EXCEEDED`, `BAD_ID`, `BAD_STATUS`, `BAD_ACTION`. The two genuine HTTP-level failures on this surface are authentication-related: `401 BAD_KEY` (missing/invalid API key) and `401 BANNED` (banned user) — these alone use a real non-200 status, because they represent the request never reaching the action dispatcher at all.

## 25.3 Frontend Error Handling

- Route Handlers in `apps/frontend/src/app/api/**` (the same-origin BFF layer, `serverApi.ts`) forward the backend's response status and body largely as-is back to the browser fetch call that triggered them.
- Client Components handling form submission (deposit, transfer, rental creation, admin adjustment forms) read the response body's `message` field and render it inline near the relevant form field or as a page-level alert — there is no single shared "toast/error banner" component audited as consistent across every screen; each interactive component handles its own error display.
- A network-level failure (backend unreachable) is handled by each component's own `try/catch` around its `fetch` call — there is no global error boundary standardizing this across the app. **Clarification Required (C-22)**: confirm whether a shared error-display convention (e.g. a single toast system) is required, since the current per-component approach was adequate for the 2-week MVP scope but is not formally standardized.

## 25.4 Webhook Error Handling

The NOWPayments webhook (API-021) returns `401 Unauthorized` for an invalid/missing HMAC signature (§14.12) and otherwise always returns `201` even when the payload is a no-op (unknown payment id, already-`FINISHED`, non-finished status) — this is deliberate: the gateway should not be told to retry-forever over a payload the backend has already correctly decided requires no action (BR-041).

## 25.5 Error Logging vs. Error Response (distinction)

An error returned to a client (§25.1–25.4) is not automatically written to the operational log — only the specific service methods listed in `20-logging-monitoring.md` §20.1 log anything explicitly (mostly provider/queue/event failures, not ordinary business-rule rejections like `NOT_ENOUGH_BALANCE`). A `NOT_ENOUGH_BALANCE` rejection, for example, is not itself logged anywhere — it is only visible in the HTTP response at the moment it happens. **This is a gap consistent with, not separate from,** the general logging gaps already documented in §20.2.

## 25.6 Recommendations (do not alter current implementation)

- **Recommendation**: add a global `HttpExceptionFilter` once request-level logging (§20.5 recommendation) is added, so every non-2xx response is captured in one place for later analysis, rather than only the subset of errors specific services happen to log today.
- **Recommendation**: standardize the frontend's error-display pattern (§25.3) once C-22 is resolved.
