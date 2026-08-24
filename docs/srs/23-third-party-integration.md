# 23 — Third-Party Integration Documentation

## 23.1 Integration Inventory

| Integration | Purpose | Direction | Status |
|---|---|---|---|
| SMS-Man | Primary SMS number provider | odoSMS → provider (outbound REST calls) | Implemented (`SmsManAdapter`) |
| Mock Provider | Local development / testing provider, no real network calls | Internal | Implemented (`MockProviderAdapter`) |
| NOWPayments | Crypto payment gateway for wallet deposits | Bidirectional (odoSMS → gateway to create a payment; gateway → odoSMS webhook to confirm it) | Implemented |
| 5sim, GrizzlySMS | Secondary/niche SMS providers identified during provider research | — | **Not yet implemented** — no adapter class exists for either. Referenced only in prior planning docs (`MASTER_PLAN.md`). |

## 23.2 Provider Abstraction Layer

All SMS providers implement a common `ProviderAdapter` interface (`06-system-architecture.md` §6.5):

```typescript
interface ProviderAdapter {
  getNumber(serviceCode: string, opts: { areaCode?: string; carrier?: string }): Promise<{ providerId: string; phoneNumber: string }>;
  checkStatus(providerId: string): Promise<{ code: string | null }>;
  cancel(providerId: string): Promise<void>;
  getBalance(): Promise<number>;
}
```

`ProviderRouterService` selects which adapter instance to use based on the `ProviderAccount.isActive` + `priority` fields (BR-030) — the rest of the application (rentals, admin) never talks to a concrete provider SDK directly, only through this interface. This means adding 5sim or GrizzlySMS support later is additive (a new adapter class implementing the same interface) and requires no change to `RentalsService` or the polling job.

## 23.3 SMS-Man Integration Detail

- Adapter: `apps/backend/src/provider/adapters/sms-man.adapter.ts`
- Auth: API token (`SMS_MAN_API_KEY` env var, sent as the `token` query parameter), per SMS-Man's REST API convention.
- Number acquisition maps to SMS-Man's `get-number` endpoint; status polling maps to `get-status`; cancellation maps to `set-status` with the cancel code.
- Failure handling: a non-2xx or provider-level error response is translated into the same `ProviderAdapter` promise-rejection contract the router expects — provider-specific error shapes are not leaked to calling code.
- **Clarification Required (C-15)**: no retry/backoff policy is currently defined for transient SMS-Man API failures (e.g. a momentary 5xx) — a failed provider call today surfaces as a rental-creation failure to the end user with no automatic retry.

## 23.4 NOWPayments Integration Detail

- Outbound: `WalletService`/`PaymentGatewayService` calls NOWPayments' invoice-creation API when a user requests a deposit (API-020), passing `amountCents` converted to the gateway's expected unit and a callback URL.
- Inbound: NOWPayments calls back to `POST /wallet/deposit/webhook` (API-021) when a payment's status changes. This is the **only** inbound third-party integration in the system.
- Security: HMAC-SHA512 signature verification over the raw request body (`14-security.md` §14.12) — this is the sole trust boundary protecting real balance credits from being forged by an arbitrary POST to the webhook URL.
- Idempotency: a `PendingDeposit.status` already `FINISHED` short-circuits the handler — repeated webhook deliveries (which the gateway may send) do not double-credit (BR-041).
- **Clarification Required (C-16)**: no dead-letter or manual-reconciliation process is defined for a webhook that never arrives (e.g. gateway outage) despite the user's payment having actually completed on-chain.

## 23.5 Provider Account Configuration

`ProviderAccount` rows are managed exclusively through the admin panel (API-057/API-058) — there is no environment-variable-only provider configuration path; credentials (`SMS_MAN_TOKEN`, etc.) are environment-scoped, but which provider is *active* and its *priority* is data-driven, not a deploy-time decision (`19-environment-configuration.md` covers the credential side; `28-admin-dashboard.md` covers the operational toggle).

## 23.6 Recommendations (do not alter current implementation)

- **Recommendation**: define a bounded retry policy (e.g. 2 retries with short backoff) for transient SMS-Man failures before relying on a single secondary provider for real traffic.
- **Recommendation**: add a scheduled reconciliation job that queries NOWPayments for any `PendingDeposit` still `WAITING`/`CONFIRMING` after a threshold, to catch a missed webhook — this closes C-16 without requiring a new integration, since the query capability already exists on the gateway's API.
