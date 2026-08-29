# API Error Handling

## Core REST API — Standard NestJS Error Shape

```json
{
  "statusCode": 400,
  "message": "Validation failed" ,
  "error": "Bad Request"
}
```
For `class-validator` failures, `message` is an array of human-readable constraint violations instead of a single string.

## HTTP Status Codes Used

| Code | Meaning | Example trigger |
|---|---|---|
| 200 / 201 | Success | Normal responses; 201 on resource creation (signup, rental, deposit) |
| 400 | Bad Request | DTO validation failure, an unrecognized body field (`forbidNonWhitelisted`), a business-rule rejection thrown as `BadRequestException` (`NOT_ENOUGH_BALANCE`, `TRANSFERS_DISABLED`, etc.) |
| 401 | Unauthorized | Missing/invalid/expired session or API key, wrong password, `TWO_FACTOR_REQUIRED`, invalid webhook signature |
| 403 | Forbidden | Valid session, insufficient role (`RolesGuard`) |
| 404 | Not Found | Unknown route, or a resource lookup that explicitly throws `NotFoundException` (e.g. transfer recipient not found) |
| 429 | Too Many Requests | Global rate limit exceeded (120 req/min/IP via `ThrottlerModule`) |
| 500 | Internal Server Error | Unhandled exception (e.g. a payment-gateway call failing without real credentials configured) |

## Business-Rule Error Codes (thrown as `BadRequestException` messages)

| Code | Meaning |
|---|---|
| `NOT_ENOUGH_BALANCE` | Insufficient balance for the requested action |
| `BAD_SERVICE` | Unknown or inactive service code |
| `MAX_PRICE_EXCEEDED` | Live retail price exceeds the caller's stated `maxPriceCents` |
| `TOO_MANY_ACTIVE_RENTALS` | Account is at its `rentalLimit` |
| `TRANSFERS_DISABLED` | Sender has not enabled wallet transfers |
| `CANNOT_TRANSFER_TO_SELF` | Sender email equals recipient email |
| `TWO_FACTOR_REQUIRED` | Login needs a TOTP code |

An internal system failure (e.g. the provider or payment gateway being unreachable) is never surfaced to a caller as a raw stack trace or provider-specific message — it is either caught and translated into one of the codes above, or (on the legacy API) mapped to a generic sms-activate-style error string. See `LegacyApiController.mapRentalError` for that mapping.

## Legacy API Error Format

Plain-text, not JSON — a bare status word: `BAD_ACTION`, `BAD_SERVICE`, `BAD_ID`, `BAD_STATUS`, `BAD_KEY` (invalid/missing API key), `BANNED`, `NO_BALANCE`, `MAX_PRICE_EXCEEDED`, `TOO_MANY_ACTIVE_RENTALS`, `NO_NUMBERS` (a catch-all for an unmapped provider failure).

## CORS / Cross-Origin Rejection

```json
{ "message": "Cross-site request blocked" }
```
Returned with `403` by the **frontend's own** middleware (`proxy.ts`) for any non-`GET`/`HEAD`/`OPTIONS` request to its `/api/*` routes whose `Origin`/`Referer` doesn't match the app's own origin — a CSRF defense layered on top of the backend's own CORS allowlist, not a backend response.

## What's Explicitly Not Documented Here

- Database-level constraint-violation errors (e.g. a unique-index conflict surfacing as a raw Prisma error) are not uniformly mapped to a friendly code in every module — **Requires confirmation**/hardening pass before relying on every such case producing a clean error to the end user.
