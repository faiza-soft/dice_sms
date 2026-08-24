# 01 — Project Overview & Scope

## 1.1 Purpose

odoSMS is a virtual phone number rental marketplace for SMS/OTP verification. A user rents a temporary phone number tied to a specific online service (e.g. WhatsApp, Telegram, Facebook), receives the verification code sent to that number, and is charged only on successful delivery of that code.

## 1.2 Problem Statement

Signing up for many online services requires a real phone number, exposing users to spam, privacy loss, and account-security risk. Existing rental services in this market are historically unreliable (numbers going dead with no refund) or have themselves shut down (see `docs/REQUIREMENTS.md` §10 risk analysis for the market history this project is built against). odoSMS addresses this with a "no code, no charge" billing guarantee (BR-001, see `03-business-logic.md`) and a resilient multi-provider sourcing architecture (see ADR-001/ADR-003 in `docs/ARCHITECTURE_DECISIONS.md`).

## 1.3 Target Users

| User Type | Description |
|---|---|
| End User (Individual) | Rents one or a few numbers for personal account verification. |
| Developer / Automation User | Uses the API (session-based or API-key-based) to rent numbers programmatically, often in bulk. |
| Administrator | Operates the platform — manages services, pricing, users, providers, and payments. |

## 1.4 System Scope

odoSMS consists of three deployable applications sharing one PostgreSQL database:

- **Backend** (`apps/backend`, NestJS) — all business logic, REST API, and the sms-activate-compatible legacy API.
- **Frontend** (`apps/frontend`, Next.js) — one application serving the public website, the authenticated client dashboard, and the authenticated admin dashboard, separated by role-based route groups (see ADR-002).
- **Mobile BFF** (`apps/mobile-bff`, Express.js) — backend-for-frontend scaffold for a future mobile app (Phase 2).

## 1.5 In-Scope Features (Current Release / MVP)

| Ref | Feature |
|---|---|
| REQ-A | User signup, login, session management |
| REQ-B | Rent a phone number for a specific service, view live status, cancel |
| REQ-C | Wallet: crypto deposit, peer-to-peer transfer, transaction history, invoices |
| REQ-D | Rental history and spending statistics |
| REQ-E | Public service catalog with live pricing |
| REQ-F | API key generation for the sms-activate-compatible legacy API |
| REQ-G | Admin: service/pricing management |
| REQ-H | Admin: user management (balance adjustment, ban/unban, rental-limit override) |
| REQ-I | Admin: provider account management (view, manual active/inactive toggle) |
| REQ-J | Admin: payments/transactions oversight |
| REQ-K | Public marketing website (landing, pricing, legal pages, contact) |

Full detail for each item is in `02-requirement-specification-srs.md`.

## 1.6 Out-of-Scope Features (Deferred — Phase 2)

| Feature | Reason for deferral |
|---|---|
| Long-Term Rental (LTR) | Not in the approved MVP scope; requires daily billing cron and auto-renew logic not yet built. |
| Referral program (commission, payouts) | Data model exists (`Referral` table, `referralCode`/`referredById` on `User`) but the commission-calculation and payout logic is not implemented. |
| Native mobile app | Only the BFF scaffold exists; no React Native client has been built. |
| Secondary/tertiary provider activation (5sim, GrizzlySMS) | Adapters are architecturally planned (Provider Abstraction Layer) but not implemented; only the primary provider path (SMS-Man in production config, a mock adapter in local dev) is live. |
| Fraud/risk detection dashboard | Basic manual ban/adjust exists in Admin > Users; automated pattern detection does not. |
| CMS / static page editor / news-blog | Not built. |
| Email/SMS notifications | Not implemented — only an internal RabbitMQ domain event (`sms.received`) exists, consumed by an unfinished mobile-push path. |
| Dynamic pricing engine (demand-based auto-repricing) | Not implemented; pricing is a static admin-set value per service. |
| Two-factor authentication | Not implemented. |
| Email verification on signup | Not implemented — **TBD / Clarification Required**: confirm whether this is required before public launch. |

## 1.7 Explicit Non-Goals

- odoSMS does not own or operate telecom infrastructure; it is a reseller-frontend over third-party wholesale SMS providers.
- odoSMS does not process card payments directly in the current release; deposits are crypto-only via a payment gateway integration.

## 1.8 Definitions

| Term | Meaning |
|---|---|
| Rental | A single phone-number lease created for one service, tracked from `WAITING` through a terminal status. |
| Provider | A third-party wholesale supplier of phone numbers (e.g. SMS-Man). |
| Legacy API | The sms-activate-compatible query-string API surface (`/stubs/handler_api.php`), authenticated by API key. |
| Ledger | The append-only `Transaction` table recording every balance change. |
