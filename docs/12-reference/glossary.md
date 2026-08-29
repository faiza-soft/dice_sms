# Glossary

## Business Terms

| Term | Meaning |
|---|---|
| Rental | A single phone-number lease created for one service, tracked from `WAITING` through a terminal status |
| No code, no charge | The core billing rule — balance is debited only when a verification code is actually received |
| Provider | A third-party wholesale supplier of phone numbers (e.g. SMS-Man) |
| Retail price | What the user is charged for a service |
| Wholesale cost | What the platform pays the provider — never shown to users |
| Referral attribution window | The 40-day period after a referred user's signup during which their spending earns their referrer a commission |
| Legacy API | The sms-activate/DaisySMS-compatible query-string API surface (`/stubs/handler_api.php`) |
| Ledger | The append-only `Transaction` table recording every balance change |
| Long-Term Rental (LTR) | A number kept indefinitely with daily auto-renewal billing — **not implemented** in the current build |
| Extra activation | Requesting a second code on an already-rented number at a reduced price — **not implemented** |
| Break-glass admin | The `ADMIN_EMAILS` env-var fallback that grants admin access independent of the database `role` column |

## Technical Terms

| Term | Meaning |
|---|---|
| DTO | Data Transfer Object — a `class-validator`-decorated class defining and validating an endpoint's expected input shape |
| Guard | A NestJS class that decides whether a request is allowed to reach its handler (`JwtAuthGuard`, `ApiKeyGuard`, `RolesGuard`) |
| Route group | A Next.js App Router folder wrapped in `(parentheses)` — organizes routes/layouts without appearing in the URL |
| Server Component / Client Component | Next.js App Router's two rendering modes — a Server Component runs only on the server (can call `backendFetch()` directly); a Client Component (`'use client'`) runs in the browser and manages interactivity |
| Edge middleware | `proxy.ts` — runs before a page renders, at the network edge, using `jose` for lightweight JWT verification (no database access) |
| Domain event | A message published to RabbitMQ representing something that happened (`sms.received`) for other services to react to asynchronously |
| BullMQ job | A scheduled or delayed unit of work backed by Redis (the rental poller, the deposit-expiry cron) |
| Tab (Wallet UI) | A filter on the transaction ledger — `all`/`deposits`/`rentals`/`refunds`/`referrals` |

## Abbreviations

| Abbreviation | Meaning |
|---|---|
| MVP | Minimum Viable Product |
| DTO | Data Transfer Object |
| RBAC | Role-Based Access Control |
| TOTP | Time-based One-Time Password (the 2FA algorithm) |
| ERD | Entity-Relationship Diagram |
| BFF | Backend-For-Frontend (`apps/mobile-bff`) |
| FCM | Firebase Cloud Messaging |
| IPN | Instant Payment Notification (NOWPayments' term for its webhook) |
| CSV | Comma-Separated Values (the admin export format) |
| RPO / RTO | Recovery Point / Time Objective (backup/DR terms — **not yet defined** for this project) |
