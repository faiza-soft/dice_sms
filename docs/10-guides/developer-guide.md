# API Integration Guide

For developers building automation on top of DiceSMS, using the legacy sms-activate/DaisySMS-compatible API surface — the intended integration point for external scripts.

## Base URL

Your backend deployment's root, e.g. `https://api.example.com` (**Requires confirmation** of the real production URL once deployed — not yet live, see [`../08-devops/deployment.md`](../08-devops/deployment.md)).

## Getting an API Key

1. Sign up / log in at the dashboard.
2. Go to **Profile** → generate an API key.
3. **Copy it immediately** — it is shown in full exactly once and cannot be retrieved again (only its hash is stored). If lost, regenerate a new one (this invalidates the old one).

## Authentication

Every request includes your key as a query parameter:
```
GET /stubs/handler_api.php?action=getBalance&api_key=<your-key>
```
This is a completely separate auth mechanism from the dashboard's session cookie — your API key is never valid on the dashboard's own REST endpoints, and a dashboard session is never valid here.

## Request Format

All requests are `GET`, all parameters in the query string, `action` selecting the operation. Responses are `text/plain`, not JSON (except `getPrices`, which returns a JSON **string** inside the plain-text body — parse it as JSON on your end regardless of the declared content type, matching the sms-activate convention).

## Typical Integration Flow

```bash
# 1. Check balance
curl "https://api.example.com/stubs/handler_api.php?action=getBalance&api_key=$KEY"
# → ACCESS_BALANCE:12.50

# 2. Rent a number
curl "https://api.example.com/stubs/handler_api.php?action=getNumber&service=wa&api_key=$KEY"
# → ACCESS_NUMBER:<rental-id>:<phone-number>

# 3. Poll for the code — every 3 seconds or more
curl "https://api.example.com/stubs/handler_api.php?action=getStatus&id=<rental-id>&api_key=$KEY"
# → STATUS_WAIT_CODE   (keep polling)
# → STATUS_OK:<code>   (done)

# 4. Optional — cancel if you no longer need it (only while still waiting)
curl "https://api.example.com/stubs/handler_api.php?action=setStatus&id=<rental-id>&status=8&api_key=$KEY"
```

## Full Action Reference

See [`../05-api/endpoints.md#legacy-api`](../05-api/endpoints.md#legacy-api-get-stubshandler_apiphp--api-key-only) for every supported `action` and its exact response format, and [`../05-api/errors.md`](../05-api/errors.md) for error codes.

## Pagination, Rate Limits

- No pagination on this surface (it's a single-resource-at-a-time integration model, matching the sms-activate convention).
- Subject to the same global rate limit as the rest of the platform: 120 requests/minute/IP.

## What's Not Available on This Surface

Requesting a second code on an already-used number (`getExtraActivation`), long-term rental management (`api/ltrs`, `setAutoRenew`), and account-info/transfer actions from the wider sms-activate convention family are **not implemented** — calling an unsupported `action` returns `BAD_ACTION`.

## Webhooks for Your Own Integration

The platform can push `sms.received` events (HMAC-SHA256-signed POST, retried with backoff) to a URL you configure from the dashboard's Profile page — this is a web-dashboard feature, not part of this legacy query-string API surface, so `getStatus` polling remains how *this* surface finds out a code arrived. See [`../05-api/webhooks.md`](../05-api/webhooks.md) for the delivery contract.

## Reselling

The API is usable for reselling (no separate reseller tier or discount program exists) — a reseller uses the same `api_key`-per-account model as any other integrator.
