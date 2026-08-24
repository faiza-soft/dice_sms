# odoSMS — Master Project Plan (End-to-End SDLC)

**Single source of truth.** এই একটা ফাইলে পুরো প্রজেক্টের পুরো lifecycle — requirement থেকে maintenance পর্যন্ত — সংক্ষিপ্ত কিন্তু সম্পূর্ণ আকারে আছে। প্রতিটা সেকশনে স্ট্যাটাস ট্যাগ করা:

**✅ Done** · **⚠️ Partial / needs work** · **❌ Not started** · **📅 Phase 2 (post-MVP, deliberately deferred)**

বিস্তারিত ডকুমেন্ট আলাদা ফাইলে আছে (রেফারেন্স দেওয়া আছে প্রতিটা সেকশনে) — এই ফাইলটা তাদের সংক্ষিপ্তসার+ইনডেক্স, যাতে একজন নতুন মানুষ শুধু এটা পড়েই পুরো প্রজেক্ট বুঝতে পারে। এই ফাইলটা এই রিপোর `docs/` ফোল্ডারেই থাকে (কোডের সাথেই, বাইরের কোনো ফোল্ডারে না) — যাতে কোড ক্লোন করলেই পুরো প্ল্যান হাতে থাকে।

---

## ১. Requirement Analysis — ✅ Done
*বিস্তারিত: প্যারেন্ট ফোল্ডারের `../../docs/REQUIREMENTS.md` (business/product-level ডকুমেন্ট, এই কোড রিপোর বাইরে রাখা)*

**Business problem**: DaisySMS (মার্চ ২০২৬) ও তার backend supplier SMS-Activate (ডিসেম্বর ২০২৫) দুটোই বন্ধ হয়ে গেছে। বাজারে একটা reliable phone-verification rental platform-এর গ্যাপ আছে।

**কী বানানো হচ্ছে**: odoSMS — virtual phone number rental platform, SMS/OTP verification-এর জন্য, wholesale SMS provider-এর উপর reseller মডেলে।

**Target users**: (ক) সাধারণ ইউজার যারা এক-দুইটা verification-এর জন্য নম্বর ভাড়া নেয়, (খ) ডেভেলপার/বিজনেস যারা bulk automation-এর জন্য API ব্যবহার করে, (গ) odoSMS-এর নিজস্ব admin টিম।

**Mandatory vs Optional vs Phase 2**: `../../docs/PROJECT_PLAN.md`-এর "2-Week MVP" বনাম "Phase 2 Roadmap" বিভাজনে স্পষ্ট করা আছে — Mandatory: Auth, Rent-a-number flow, Wallet (deposit/transfer), Admin (services/users/providers/payments), Landing page, Legacy API। Phase 2: LTR, Referral program, Mobile app, Multi-provider auto-failover activation, Dynamic pricing engine, Fraud dashboard।

---

## ২. Business Logic — ✅ Done (আংশিক ছড়ানো)
*বিস্তারিত: `../../docs/REQUIREMENTS.md` §১-৪, কোডে ইমপ্লিমেন্টেড (`apps/backend/src/`)*

মূল বিজনেস রুলগুলো:
- **"No code, no charge"**: ব্যালেন্স কাটা হয় শুধু SMS কোড successfully receive হলে (`RentalPollingProcessor`)।
- **Concurrency limit**: প্রতি ইউজার ডিফল্ট ২০টা active rental (`User.rentalLimit`)।
- **Max price protection**: API/legacy কলে `max_price` দিলে তার চেয়ে বেশি দামে রেন্ট হবে না (`MAX_PRICE_EXCEEDED`)।
- **Transfer rules**: সেলফ-ট্রান্সফার নিষেধ, `transfersEnabled` টগল অফ থাকলে ট্রান্সফার ব্লক (`WalletService.transfer`)।
- **Deposit idempotency**: একই webhook দুইবার এলেও ব্যালেন্স দুইবার ক্রেডিট হবে না (`PendingDeposit.status === 'FINISHED'` চেক)।
- **Admin adjustment**: প্রতিটা ম্যানুয়াল balance adjustment একই সাথে `Transaction` (ledger) এবং `AdminAuditLog`-এ (audit trail) রেকর্ড হয়।
- **Role bootstrap**: Admin role কোনো DB কলাম না — লগইনের সময় `ADMIN_EMAILS` env var থেকে derive হয় (MVP-simplification, স্পষ্ট কমেন্ট দেওয়া আছে কোডে)।

**⚠️ Gap**: এই রুলগুলো এখনো কোনো আলাদা "Business Logic Document"-এ centralized না — কোডের কমেন্ট ও `REQUIREMENTS.md`-এ ছড়ানো আছে।

---

## ৩. Project Scope — ✅ Done
*বিস্তারিত: `../../docs/PROJECT_PLAN.md`*

| In scope (MVP) | Out of scope (Phase 2) |
|---|---|
| Website (landing+auth+legal pages) | Referral marketing page, Status page |
| Client Dashboard (rent/wallet/history/profile) | Referrals dashboard page, LTR UI |
| Admin Dashboard (overview/services/users/providers/payments) | Fraud dashboard, CMS, full Settings |
| Legacy sms-activate-compatible API | Full Swagger-first public API docs polish |
| Single active provider (mock in dev) | Multi-provider auto-failover activation |
| Mobile BFF scaffold (Express) | পূর্ণাঙ্গ Mobile App (React Native) |

নতুন যেকোনো ফিচার চাইলে সেটা `PROJECT_PLAN.md`-এ নতুন Phase হিসেবে যোগ হবে, existing MVP scope-এ ঢুকবে না।

---

## ৪. User Roles & Permissions — ⚠️ কোডে আছে, আলাদা ডকুমেন্ট নাই

| Role | দেখতে পারে | করতে পারে |
|---|---|---|
| **Guest** (unauthenticated) | Website, Pricing, Login/Signup | সাইনআপ |
| **User** (`role: user`) | `/dashboard`, `/wallet`, `/history`, `/profile` | নম্বর রেন্ট, ওয়ালেট ডিপোজিট/ট্রান্সফার, নিজের API key জেনারেট |
| **Admin** (`role: admin`, ADMIN_EMAILS-বেসড) | সবকিছু + `/admin/*` | সার্ভিস add/edit, ইউজার balance/ban ম্যানেজ, provider active/inactive টগল, সব transaction দেখা |

**Enforcement — দুই লেয়ারে**:
1. Frontend: `apps/frontend/src/proxy.ts` (Next.js 16 এর "proxy" কনভেনশন, আগে middleware.ts ছিল) — UX-লেভেল রিডাইরেক্ট।
2. Backend: `JwtAuthGuard` + `RolesGuard` + `@Roles('admin')` — **আসল সিকিউরিটি বাউন্ডারি**, frontend guard বাইপাস করলেও API রিজেক্ট করবে।

**❌ Action item**: আলাদা `USER_ROLES.md` ডকুমেন্ট এখনো লেখা হয়নি (এই সেকশনটাই তার সংক্ষিপ্ত ভার্সন)।

---

## ৫. User Flow / Business Workflow — ❌ আলাদা ডকুমেন্ট নাই (এখানে সংক্ষেপে)

**Signup → Rent → Receive flow**:
1. `/signup` → email+password → JWT issue → httpOnly cookie সেট → `/dashboard`-এ রিডাইরেক্ট
2. Dashboard-এ সার্ভিস সিলেক্ট → "Rent Number" → balance চেক → provider থেকে নম্বর অ্যাসাইন → status `WAITING`
3. Background worker প্রতি ৩ সেকেন্ডে পোল করে → কোড এলে status `RECEIVED` + balance debit + RabbitMQ ইভেন্ট পাবলিশ
4. এক্সপায়ার হয়ে গেলে (৭ মিনিট) কোড না এলে status `EXPIRED`, কোনো চার্জ নেই

**Edge cases (কোডে হ্যান্ডেল করা)**:
- Insufficient balance → `NOT_ENOUGH_BALANCE`
- Unknown service → `BAD_SERVICE`
- Too many active rentals → `TOO_MANY_ACTIVE_RENTALS`
- Banned user login → `UnauthorizedException`
- Invalid/replayed webhook → HMAC verify fail বা idempotency চেক

**❌ Action item**: সম্পূর্ণ flow diagram (visual) এবং Wallet/Admin-এর জন্য একই রকম ডকুমেন্টেড flow এখনো বাকি।

---

## ৬. Project Planning (Timeline) — ✅ Done
*বিস্তারিত: `../../docs/PROJECT_PLAN.md`, `../../docs/odoSMS_Presentation_Prompt.md` Slide 22-23*

২-সপ্তাহ MVP স্প্রিন্ট (Day 1-14) সম্পন্ন হয়েছে Day 13 (QA) পর্যন্ত — বাস্তবে Docker-এ তুলে end-to-end টেস্ট করা হয়েছে। **Day 14 (Production Deployment) বাকি।**

---

## ৭. UI/UX — ✅ Done (প্ল্যান লেভেলে)
*বিস্তারিত: `WEBSITE_PLAN.md`, `DASHBOARD_PLAN.md`*

Website-এর ১৬টা পেজ ও Dashboard-এর ১৪টা পেজ (Client+Admin) প্রতিটার সেকশন-বাই-সেকশন প্ল্যান করা হয়েছে এবং কোডে স্টাব/ইমপ্লিমেন্টেড।

---

## ৮. System Architecture — ✅ Done
*বিস্তারিত: `ARCHITECTURE_DECISIONS.md`*

```
Next.js (Web — public+client+admin, role-based route groups)
        │  REST (fetch)
NestJS Core API (Auth / Rentals / Wallet / Services / Admin / Legacy API)
        │                              │
   RabbitMQ (domain events)     Redis + BullMQ (rental polling, delayed jobs)
        │
Provider Abstraction Layer (SMS-Man primary / 5sim secondary / GrizzlySMS niche)
        │
PostgreSQL (system of record, via Prisma)

Express.js Mobile BFF ──(future)── React Native App
```

**মূল আর্কিটেকচার সিদ্ধান্ত** (ADR ফরম্যাটে):
- ADR-001: Backend provider = SMS-Man primary (SMS-Activate ও DaisySMS দুটোই বন্ধ হয়ে যাওয়ার পর যাচাই করে)
- ADR-002: একটাই frontend app, ৩টা আলাদা app না — role-based route group দিয়ে
- ADR-003: Provider Abstraction Layer হার্ড রিকোয়ারমেন্ট, optimization না — কারণ এই ইন্ডাস্ট্রিতে single-provider dependency-ই DaisySMS/SMS-Activate-এর প্রধান ব্যর্থতার কারণ

মনোরেপো (npm workspaces) + Docker Compose দিয়ে পুরো স্ট্যাক এক কমান্ডে ওঠে — heavy microservices architecture ইচ্ছাকৃতভাবে এড়ানো হয়েছে (project-এর সাইজের তুলনায় অপ্রয়োজনীয়)।

---

## ৯. System Design — ✅ Done (আর্কিটেকচারের অংশ হিসেবে)

Module boundaries: `AuthModule`, `RentalsModule`, `WalletModule`, `ServicesModule`, `AdminModule`, `ProviderModule`, `EventsModule`, `QueueModule`, `LegacyApiModule` — প্রতিটা NestJS-এ আলাদা মডিউল, স্পষ্ট dependency injection দিয়ে যুক্ত।

---

## ১০. Database Design & ERD — ⚠️ Schema আছে, visual ERD নাই

Prisma schema (`apps/backend/prisma/schema.prisma`)-তে সব entity ডিফাইন করা:

`User`, `Service`, `ProviderAccount`, `ProviderServiceMap`, `Rental`, `SmsCode`, `Transaction`, `PendingDeposit`, `Referral`, `Webhook`, `PushDevice`, `AdminAuditLog`

**Design সিদ্ধান্ত**:
- টাকা সবসময় integer cents-এ (floating-point bug এড়াতে)
- `ProviderServiceMap` — many-to-many junction (কোন সার্ভিস কোন provider-এ কী কোডে/দামে ম্যাপড, একাধিক provider সাপোর্ট করার জন্য)
- Referral relation self-referencing on `User` (`referredById`)

**❌ Action item**: visual ERD ডায়াগ্রাম এখনো বানানো হয়নি (শুধু schema.prisma টেক্সট আকারে আছে)।

---

## ১১. API Specification — ⚠️ Swagger auto-generated, formal spec doc নাই

- REST API: `http://localhost:3000/docs` (Swagger UI, `@nestjs/swagger` দিয়ে auto-generated)
- Legacy sms-activate-compatible API: `GET /stubs/handler_api.php?api_key=...&action=...` — ডকুমেন্টেড `apps/frontend/(public)/api` পেজে (getBalance/getNumber/getStatus/setStatus/getPrices)
- Pagination/filtering/sorting এখনো কোনো লিস্ট এন্ডপয়েন্টে ইমপ্লিমেন্ট হয়নি (ডেটা ভলিউম কম থাকায় MVP-তে দরকার হয়নি — Phase 2-তে দরকার হবে ইউজার/ট্রানজেকশন বাড়লে)

---

## ১২. Backend Architecture — ✅ Done
*কোড-লেভেল, `apps/backend/src/`*

Controller → Service → Prisma — স্তর আলাদা রাখা হয়েছে প্রতিটা মডিউলে। Business logic controller-এ না রেখে service layer-এ (`RentalsService`, `WalletService` ইত্যাদি) — যাতে legacy API ও REST API একই লজিক শেয়ার করে (`LegacyApiController` সরাসরি `RentalsService`/`ServicesService` কল করে, নিজের কোনো ডুপ্লিকেট লজিক নাই)।

---

## ১৩. Authentication & Authorization — ✅ Done
*বিস্তারিত: `SECURITY_REQUIREMENTS.md` §২-৩*

Signup/Login/Refresh/Me, argon2 hashing, JWT (৭ দিন expiry, role claim সহ), httpOnly cookie। API key আলাদা mechanism (sha256-hashed, legacy API-র জন্য, JWT-র সাথে cross-authenticate করে না)। **❌ Email verification এখনো নাই, ❌ 2FA নাই** (MVP-তে দরকার নেই বলে সিদ্ধান্ত)।

---

## ১৪. Security — ⚠️ আংশিক, blocking gap আছে
*বিস্তারিত: `SECURITY_REQUIREMENTS.md`*

✅ argon2, httpOnly JWT, server-side RBAC, helmet, rate limiting (120/min/IP), webhook HMAC verification, Prisma (SQL injection-প্রুফ)।
**❌ BLOCKING**: CORS পুরো খোলা (`app.enableCors()` no options) — প্রোডাকশনে যাওয়ার আগে fix করতে হবে। Dev-secret defaults প্রোডাকশনে যাওয়া চলবে না।

---

## ১৫. Frontend Architecture — ✅ Done
*বিস্তারিত: `ARCHITECTURE_DECISIONS.md` ADR-002*

একটাই Next.js app, route group দিয়ে বিভক্ত: `(public)`, `(client)`, `(admin)`। BFF প্যাটার্ন — Next.js নিজেই `/api/*` route handler দিয়ে NestJS backend-কে প্রক্সি করে, httpOnly cookie কখনো client JS-এ এক্সপোজ হয় না।

---

## ১৬. Website — ✅ Done (MVP scope)
*বিস্তারিত: `WEBSITE_PLAN.md`*

Home (hero, how-it-works, feature highlights, live pricing preview, FAQ preview), Pricing (লাইভ ডেটা), Login/Signup (আসল ফর্ম, backend-connected), Privacy/Terms/Contact/Forgot-Password স্টাব, API docs পেজ।

---

## ১৭. Client Dashboard — ✅ Done (MVP scope)
*বিস্তারিত: `DASHBOARD_PLAN.md` Part A*

Dashboard (rent form + লাইভ পোলিং টেবিল), Wallet (deposit/transfer/history), History, Profile (API key generate/regenerate)। Referrals পেজ 📅 Phase 2 স্টাব।

---

## ১৮. Admin Dashboard — ✅ Done (MVP scope)
*বিস্তারিত: `DASHBOARD_PLAN.md` Part B*

Overview (লাইভ stats), Services (CRUD+toggle), Users (adjust balance+ban), Providers (toggle active), Payments (read-only feed)। Fraud/Referral-payouts/CMS/full-Settings 📅 Phase 2।

---

## ১৯. Integration Specification — ⚠️ আংশিক

| Integration | স্ট্যাটাস |
|---|---|
| NOWPayments (crypto deposit) | ✅ ইমপ্লিমেন্টেড, HMAC webhook verify সহ — ⚠️ exact field-shape লাইভ অ্যাকাউন্ট দিয়ে ভেরিফাই করা হয়নি |
| SMS-Man (primary provider) | ✅ Adapter লেখা — ⚠️ exact endpoint shape ভেরিফাই বাকি (docs blocked bot-protection দিয়ে) |
| 5sim / GrizzlySMS | 📅 Phase 2 — adapter এখনো লেখা হয়নি, শুধু architecture-এ জায়গা রাখা আছে |
| Firebase Cloud Messaging | 📅 Phase 2 (mobile push) — mobile-bff-তে কোড আছে কিন্তু backend-এর push-devices endpoint এখনো নাই |

**Failure handling**: প্রতিটা external call-এ try/catch + graceful error code (কোনো raw exception ইউজারের কাছে যায় না)।

---

## ২০. Notification / File / Queue — ⚠️ Queue আছে, বাকি দুটো নাই

- **Queue**: ✅ BullMQ (rental polling, delayed retry) + RabbitMQ (domain events) — দুটোই কাজ করছে, verified।
- **Notification**: ⚠️ শুধু RabbitMQ ইভেন্ট পাবলিশ হয় (`sms.received`) — mobile push কনজিউমার কোড আছে কিন্তু backend-এ push-device রেজিস্ট্রেশন এন্ডপয়েন্ট নাই, তাই আসল push কাজ করবে না এখনো। Email notification এখনো নাই।
- **File Management**: ❌ কোনো ফিচারই নাই এখনো (MVP-তে দরকার হয়নি)।

---

## ২১. Testing — ⚠️ Strategy আছে, tests নাই
*বিস্তারিত: `TESTING_STRATEGY.md`*

**❌ 0% automated coverage** — পুরো MVP ম্যানুয়ালি curl দিয়ে ভেরিফাই করা হয়েছে (signup→login→rent→poll→charge, legacy API, RBAC redirect — সব কাজ করেছে)। Strategy doc-এ priority order লেখা আছে (WalletService প্রথম, কারণ টাকার লজিক)।

---

## ২২. QA & Bug Management — ⚠️ Ad-hoc, প্রসেস ডকুমেন্টেড নাই

QA পাস চলাকালীন ৮টা রিয়েল বাগ পাওয়া গিয়েছিল (npm dependency version mismatch, Prisma schema syntax, TypeScript `import type` errors, OpenSSL missing in Alpine, amqplib type mismatch, Redis port conflict, RabbitMQ race condition) — সবগুলো ফিক্স করে কমিট করা হয়েছে backend/mahbub ও infra/mahbub ব্রাঞ্চে। **❌ কোনো formal bug-tracking প্রসেস (severity/priority ফরম্যাট) এখনো সেট করা হয়নি।**

---

## ২৩. Code Review & Git — ✅ Done
*বিস্তারিত: `GIT_WORKFLOW.md`*

`main` (শুধু release-এ) ← `dev` (integration) ← area-based feature branches (`backend/mahbub`, `client-dashboard/mahbub`, `admin-dashboard/mahbub`, `website/mahbub`, `mobile-bff/mahbub`, `infra/mahbub`)। Conventional Commits। **❌ Code review প্রসেস (PR template, reviewer checklist) এখনো ডকুমেন্টেড না** — এখন পর্যন্ত single-developer flow।

---

## ২৪. CI/CD — ❌ Pipeline নাই, শুধু spec আছে
*বিস্তারিত: `CICD_SPECIFICATION.md`*

কোনো automated pipeline নাই — সব বিল্ড/টেস্ট/ডিপ্লয় ম্যানুয়াল। Target GitHub Actions ফ্লো ডকুমেন্ট করা আছে (PR checks → dev/staging deploy → main/production deploy)।

---

## ২৫. Staging — ❌ Environment নাই

কোনো staging সার্ভার provision করা হয়নি এখনো। শুধু local Docker dev এবং (ভবিষ্যতের) production — মাঝখানের ধাপ ফাঁকা।

---

## ২৬. UAT — ❌ হয়নি

Client/business-owner-লেভেলে কোনো formal UAT সাইকেল এখনো হয়নি। ম্যানুয়াল QA-ই এখন পর্যন্ত একমাত্র ভেরিফিকেশন।

---

## ২৭. Production Deployment — ❌ বাকি (Day 14)
*বিস্তারিত: `PRODUCTION_RELEASE_CHECKLIST.md`*

চেকলিস্ট রেডি (Security/DB/Infra/Smoke-test/Payments/Monitoring/Rollback — সব সেকশন)। **কোনো production hosting/domain এখনো ঠিক করা হয়নি** — এটাই এই মুহূর্তের সবচেয়ে বড় ব্লকার।

---

## ২৮. Monitoring — ❌ নাই

শুধু `docker compose logs` — কোনো durable log aggregation, uptime monitoring, বা alerting সিস্টেম এখনো নাই। `PRODUCTION_RELEASE_CHECKLIST.md` §৮-এ action item হিসেবে আছে।

---

## ২৯. Backup & Recovery — ⚠️ Plan আছে, implementation নাই
*বিস্তারিত: `BACKUP_DISASTER_RECOVERY.md`*

এখন কোনো ব্যাকআপ নেই (শুধু local Docker volume)। Schedule/retention/restore-procedure ডকুমেন্ট করা আছে, বাস্তবায়ন প্রোডাকশন ইনফ্রার সাথে যুক্ত।

---

## ৩০. Documentation — ✅ এই ফাইলটাই তার প্রমাণ

**নীতি**: Documentation = source of truth, code = তার implementation। এই প্রজেক্টে ডকুমেন্টেশন কোডের **পরে** এসেছে বেশিরভাগ ক্ষেত্রে (implementation-first হয়ে গিয়েছিল), যেটা প্রথাগত SDLC নিয়মের উল্টো — এই মাস্টার প্ল্যান সেটা রিকনসাইল করার চেষ্টা। **ভবিষ্যতে নতুন ফিচারের ক্ষেত্রে ডকুমেন্টেশন-ফার্স্ট নিয়ম মেনে চলা উচিত** (Section ৩১ দেখুন)।

সব ডকুমেন্টের ইনডেক্স:
```
../../docs/  (business/product level — এই কোড রিপোর বাইরে, প্যারেন্ট ফোল্ডারে)
├── REQUIREMENTS.md
├── PROJECT_PLAN.md
└── odoSMS_Presentation_Prompt.md

docs/  (এই ফোল্ডার — engineering/repo level, কোডের সাথেই থাকে)
├── MASTER_PLAN.md          ← এই ফাইল
├── GIT_WORKFLOW.md
├── ARCHITECTURE_DECISIONS.md
├── WEBSITE_PLAN.md
├── DASHBOARD_PLAN.md
├── SECURITY_REQUIREMENTS.md
├── BACKUP_DISASTER_RECOVERY.md
├── CICD_SPECIFICATION.md
├── TESTING_STRATEGY.md
└── PRODUCTION_RELEASE_CHECKLIST.md
```

---

## ৩১. Maintenance & Change Management — ❌ প্রসেস ডকুমেন্টেড নাই

এখনো প্রোডাকশনে যায়নি বলে এই প্রসেস এখনো active না। **নীতি ঠিক করা আছে** (ভবিষ্যতের জন্য): কোনো নতুন ফিচার বা বিজনেস-রুল পরিবর্তন হলে আগে `REQUIREMENTS.md`/`PROJECT_PLAN.md` আপডেট, impact analysis, তারপর development — কোনো ডেভেলপার নিজের সিদ্ধান্তে approved logic বদলাবে না।

---

## সারসংক্ষেপ — এখন কোথায় দাঁড়িয়ে আছি

**✅ শক্ত ভিত্তি**: Requirement, Business Logic, Scope, Architecture, Backend, Frontend, Website, Client+Admin Dashboard — সব বানানো ও ম্যানুয়ালি end-to-end ভেরিফাইড।

**❌ Production যাওয়ার আগে সবচেয়ে বড় ৪টা ব্লকার**:
1. **CORS ফিক্স** (এখন সব origin allow করছে) — ৫ মিনিটের কাজ কিন্তু critical
2. **Production hosting/domain/SSL** — এখনো কিছুই provision হয়নি
3. **Real secrets** (JWT_SECRET, DB password, payment keys) — dev defaults প্রোডাকশনে যাওয়া চলবে না
4. **কমপক্ষে critical-path টেস্ট** (Wallet/Rentals) — 0% coverage নিয়ে টাকা-সংক্রান্ত সিস্টেম প্রোডাকশনে পাঠানো ঝুঁকিপূর্ণ

**পরবর্তী যৌক্তিক ধাপ**: `PRODUCTION_RELEASE_CHECKLIST.md` ধরে এই ৪টা ব্লকার একে একে বন্ধ করা, তারপর Day 14 deployment।
