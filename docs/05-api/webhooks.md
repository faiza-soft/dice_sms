# Webhook Documentation

## Inbound: NOWPayments Deposit Confirmation (Implemented)

The platform *receiving* a webhook from its payment gateway. (Outbound webhooks *to* end users are a separate, now-implemented feature — see below.)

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

## Outbound Webhooks (User-Configured) — Implemented

A user registers a URL via `PUT /webhooks/me` (the Profile page's "Instant SMS Webhook URL" field) and gets back a signing secret, shown once. From then on, every `sms.received` domain event for that user (the same RabbitMQ `odosms.events` exchange the mobile push pipeline below also consumes) is enqueued onto a dedicated BullMQ queue and delivered as a POST to that URL — matching the originally-planned sms-activate/DaisySMS convention this doc used to describe as unbuilt.

| | |
|---|---|
| Trigger | `sms.received` domain event (a code arrives on one of the user's rentals) |
| Delivery | `POST` to the configured URL, `Content-Type: application/json` |
| Signature | `X-DiceSMS-Signature: sha256=<hex hmac>` — HMAC-SHA256 over the raw JSON body using the webhook's own secret (`whsec_...`, shown once at creation/regeneration) |
| Retry | BullMQ, 6 attempts, exponential backoff starting at 5s, on any non-2xx response or timeout (8s) |
| Code | `apps/backend/src/webhooks/` — `WebhookEventsConsumer` (RabbitMQ → queue), `WebhookDeliveryProcessor` (queue → HTTP), `WebhookDeliveryService` (signing + the actual POST, shared with the manual "Send test" endpoint) |

**`Webhook.signingSecretEncrypted` is AES-256-GCM encrypted at rest**, not hashed — same `secret-cipher.ts` helper and `CREDENTIALS_ENCRYPTION_KEY` that `ProviderAccount.apiKeyEncrypted` already uses. A one-way hash can't be used to re-sign every later delivery, so the value has to stay reversible; only `WebhooksService.findMineForDelivery()` ever decrypts it, and it's never returned to a client except immediately after being (re)generated. Only `POST /webhooks/me/test` and `POST /webhooks/me/regenerate-secret` are worth calling out beyond the CRUD you'd expect — the former fires one real, immediately-awaited delivery (bypassing the queue) so the UI can show a pass/fail result in the same request; the latter rotates the secret without changing the URL.

## Push Notifications (Removed)

An `apps/mobile-bff` scaffold previously had a RabbitMQ → Firebase Cloud Messaging pipeline listening for the backend's `sms.received` event, meant to push it to a registered mobile device. It was removed as unused — no mobile client ever existed to register a device or consume the BFF at all. `PushDevice` in `schema.prisma` is what's left: a real, migrated table nothing populates or reads now, pending a decision to drop it.
