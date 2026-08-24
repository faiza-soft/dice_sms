# 24 — Notification System Documentation

## 24.1 Notification Channels — Current State

| Channel | Status | Detail |
|---|---|---|
| In-app / dashboard | Implemented | Rental status, wallet balance, and transaction changes are visible by the client polling the relevant endpoint (`GET /rentals`, `GET /wallet`) — there is no separate "notifications" feed, the data itself is the notification. |
| Push notifications | **Not functional** | `PushDevice` table exists (DB-011) and `apps/mobile-bff/src/services/pushConsumer.ts` consumes the `sms.received` RabbitMQ event, but no actual push provider (FCM/APNs) integration is wired — the consumer currently logs the event, it does not send a device push. See Clarification C-08 in `05-system-workflow.md`. |
| Email notifications | Not implemented | No transactional email is sent for any event (signup confirmation, deposit received, code received, low balance, etc.). |
| Webhook notifications (to end users) | Table exists, unused | `Webhook` table (DB-010) allows a `url` per user in principle, but nothing in the current codebase ever POSTs to it. |

## 24.2 Event Source

The one real-time event that exists end-to-end is `sms.received`, published to RabbitMQ's `odosms.events` topic exchange whenever `RentalPollingProcessor` detects a new code for a `WAITING` rental (`06-system-architecture.md` §6.4). This is the sole domain event in the system today — no other lifecycle event (deposit confirmed, rental expired, admin adjustment) is published as a discrete event; those are only reflected as direct database state changes.

## 24.3 Delivery Guarantees

RabbitMQ delivery for `sms.received` is at-least-once (standard queue behavior, no dedup key implemented on the consumer side). Since the mobile-bff consumer currently only logs the event and does not yet act irreversibly on it (§24.1), duplicate delivery has no observable side effect today. **This must be revisited once a real push-send is implemented**, to avoid double-notifying a user for the same code.

## 24.4 Clarification Required (C-17)

No approved specification exists for:
- Which events should trigger a notification (code received? deposit confirmed? low balance? admin ban?).
- Which channels are required for launch (push only, or also email).
- Whether notification preferences are user-configurable.

Until this is defined, the notification system remains at "event bus exists, no actual delivery" — this is accurately reflected as a gap, not silently built out with assumed requirements.

## 24.5 Recommendations (do not alter current implementation)

- **Recommendation**: implement the FCM send in `pushConsumer.ts` first — the event plumbing (RabbitMQ, `PushDevice` registration) is already built; the remaining gap is only the actual provider SDK call.
- **Recommendation**: add an idempotency key (e.g. `rentalId:codeHash`) to the consumer before wiring a real push send, to guard against RabbitMQ's at-least-once redelivery causing duplicate pushes.
