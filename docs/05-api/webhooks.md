# Webhook Documentation

## Inbound: NOWPayments Deposit Confirmation (Implemented)

The only real webhook in the system — the platform *receiving* a webhook from its payment gateway. (Outbound webhooks *to* end users are a separate, unimplemented feature — see below.)

| | |
|---|---|
| Provider | NOWPayments |
| Endpoint | `POST /wallet/deposit/webhook` |
| Trigger | A crypto payment's status changes (in particular, reaches `finished`) |
| Auth | HMAC-SHA512 signature over the **raw** request body, header `x-nowpayments-sig` |

**Signature verification:** `main.ts` boots Nest with `rawBody: true` specifically so the exact bytes NOWPayments sent are available (`req.rawBody`) — verifying against a re-serialized/re-parsed body would produce a different signature and always fail. The handler computes an HMAC-SHA512 over the raw body (with the gateway's own key-sorting convention) using `NOWPAYMENTS_IPN_SECRET`, and rejects with `401` if it doesn't match or the header is missing.

**Idempotency:** The webhook can arrive more than once for the same payment (normal gateway retry behavior). `WalletService.handleDepositWebhook` checks the matching `PendingDeposit.status` first — if it's already `FINISHED`, the webhook is a no-op rather than crediting the balance again.

**Payload handling:** Only trusted, signature-verified payloads reach the balance-crediting code path. An unknown `gatewayPaymentId` (no matching `PendingDeposit`) is silently ignored rather than erroring, since gateways retry and an unknown id is not actionable.

**Failure handling:** A non-`finished` status (e.g. `waiting`, `confirming`, `failed`, `expired`) updates the `PendingDeposit.status` field without crediting anything.

**Retry:** Retry behavior is entirely the gateway's responsibility — this endpoint has no outbound retry logic of its own (it's a receiver, not a sender).

## Outbound Webhooks (User-Configured) — Not Implemented

The `Webhook` table (`userId`, `url`, `secretHash`, `isActive`) exists in the schema, and the original project planning documents describe a "notify my own server when a code arrives" feature (matching the sms-activate/DaisySMS convention of an HMAC-signed POST with retry-with-backoff on non-2xx). **No delivery code exists** — nothing in the current codebase reads from the `webhooks` table or ever sends an outbound HTTP request to a user-configured URL. This is tracked as a Phase 2 item, not a bug — see [`../01-overview/scope.md`](../01-overview/scope.md).

## Push Notifications (Related, Also Not Delivering)

Not a webhook in the HTTP sense, but architecturally adjacent: `apps/mobile-bff` has a complete RabbitMQ → Firebase Cloud Messaging pipeline (`pushConsumer.ts`, `firebase.ts`) that listens for the backend's `sms.received` domain event and would push it to a registered device — but nothing ever writes a row to `push_devices`, since no mobile client exists to register one. The pipeline is real, tested code with no live traffic reaching it yet.
