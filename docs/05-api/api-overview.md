# API Overview

DiceSMS exposes **two separate API surfaces**, deliberately non-interchangeable:

| Surface | Base | Auth | Consumers |
|---|---|---|---|
| **Core REST API** | Backend root (e.g. `http://localhost:3000` in dev) | JWT session cookie (or Bearer token) | The dashboard frontend, primarily |
| **Legacy API** | `GET /stubs/handler_api.php` | `?api_key=` query param | External automation scripts written for the sms-activate/DaisySMS convention |

Interactive OpenAPI/Swagger documentation for the Core REST API is auto-generated and served at **`/docs`** on the running backend (`SwaggerModule.setup('docs', app, document)` in `main.ts`) — the Legacy API is deliberately excluded from it (`@ApiExcludeController()`), since it's a stable external contract documented by convention, not part of the evolving REST surface.

## Response Conventions

- Core REST API: JSON, using NestJS's default success/error envelope (no custom wrapper — a successful response is the resource itself or a paginated `{ items, total, page, limit, pageCount }` shape for list endpoints).
- Legacy API: `text/plain`, sms-activate-style colon-delimited strings (e.g. `ACCESS_NUMBER:<id>:<phone>`) or a bare status word (`STATUS_OK`, `BAD_ACTION`).

## Pagination

List endpoints across admin and wallet/rentals modules share one query shape (`ListQueryDto`): `page`, `limit`, `search` — returning `{ items, total, page, limit, pageCount }`. See [`endpoints.md`](endpoints.md) for which endpoints support it.

## Versioning

**Not implemented.** There is no `/v1/` prefix or API-version header — the Core REST API is unversioned. The Legacy API is implicitly "versioned" by convention compatibility with the sms-activate/DaisySMS API shape, not by an explicit version string.

## Full Endpoint List

See [`endpoints.md`](endpoints.md). Authentication mechanics are in [`authentication.md`](authentication.md). Standard error shapes are in [`errors.md`](errors.md). The one real webhook (inbound, from the payment gateway) is in [`webhooks.md`](webhooks.md).
