# নতুন Audit Findings (2026-09-13)

`docs/CODE_REVIEW.md`-এর সব পুরনো item ফিক্স হওয়ার পর ৪টা এজেন্ট দিয়ে আলাদাভাবে backend, frontend, database schema, আর frontend-backend API integration — পুরোটা আবার ঘেঁটে দেখা হয়েছে। নিচে যা যা নতুন সমস্যা পাওয়া গেছে, কোনোটাই এখনো ফিক্স করা হয়নি — শুধু লিস্ট।

---

## ১. গুরুত্বপূর্ণ — টাকা/ডেটা সঠিকতার সমস্যা

### ~~১.১ Double-charge race (Rental polling)~~ (ফিক্স হয়েছে)
**ফাইল:** `apps/backend/src/rentals/processors/rental-polling.processor.ts:174`

**Update:** ফিক্স হয়েছে — SmsCode/charge তৈরির আগেই `tx.rental.updateMany({ where: { id, status: 'WAITING' }, data: { status: 'RECEIVED' } })` দিয়ে conditional claim করা হয় (balance-debit-এর ঠিক একই idiom)। `count === 0` মানে অন্য একটা concurrent execution আগেই claim করে ফেলেছে — তখন কোনো কোড/চার্জ তৈরি হয় না। নতুন ইউনিট টেস্ট (lost-the-race branch) যোগ হয়েছে; real dev stack-এ একটা রেন্টাল তৈরি করে normal path-ও যাচাই করা হয়েছে (ঠিক একটা করে SmsCode/Transaction/OutboxEvent তৈরি হয়েছে)।

`rental.status`-কে `WAITING` থেকে `RECEIVED`-এ পরিবর্তন করা হয় unconditional update দিয়ে — ঠিক নিচেই থাকা balance-debit-এর মতো conditional (`updateMany` + `where` check) না। যদি কোনো কারণে একই রেন্টালের poll job দুইবার ওভারল্যাপ করে চলে (BullMQ-এর stall/retry হলে সম্ভব), তাহলে একই কোডের জন্য দুইবার SmsCode তৈরি, দুইবার চার্জ, এমনকি দুইবার referral commission পর্যন্ত হয়ে যেতে পারে।

### ~~১.২ Referral commission-এর lifetime cap race করে~~ (ফিক্স হয়েছে)
**ফাইল:** `apps/backend/src/rentals/referral-commission.ts:41`

**Update:** ফিক্স হয়েছে — এখন `totalEarnedCents` increment-টা প্রথমে claim করা হয় (`tx.referral.updateMany` যার `where`-এ ঠিক আগে read করা `totalEarnedCents`-ই থাকে), referrer-এর balance credit তার *পরে*। মাঝে অন্য কোনো concurrent commission `totalEarnedCents` পাল্টে ফেললে claim ব্যর্থ হয় (`count === 0`) — তখন referrer-কে কিছুই credit করা হয় না। ৭টা নতুন ইউনিট টেস্ট (cap-limiting, race-lost branch সহ) যোগ করা হয়েছে।

$1000 lifetime cap-এর হিসাব read-then-write পদ্ধতিতে হয়, আর এই ফাংশন ৩টা আলাদা জায়গা থেকে (৩টা আলাদা transaction-এ) কল হয়। একই referred ইউজারের দুইটা রেন্টাল কাছাকাছি সময়ে resolve হলে referrer-এর commission cap ছাড়িয়ে যেতে পারে।

### ~~১.৩ Admin balance adjustment-এ কোনো নিচের সীমা (floor) নেই~~ (ফিক্স হয়েছে)
**ফাইল:** `apps/backend/src/admin/admin-users.service.ts:119`

**Update:** ফিক্স হয়েছে — negative adjustment এখন conditional `updateMany` দিয়ে claim করা হয় (`balanceCents: { gte: -amount }`), ব্যর্থ হলে `BadRequestException('This adjustment would leave the balance negative')`। Live dev stack-এ সরাসরি admin API দিয়ে চেষ্টা করে দেখা হয়েছে — বড় overdraft চেষ্টা 400 দিয়ে আটকায়, ব্যালেন্স অপরিবর্তিত থাকে; ছোট বৈধ debit স্বাভাবিকভাবে কাজ করে।

কোডের বাকি সব জায়গায় ব্যালেন্স কমানোর সময় `balanceCents >= amount` শর্ত চেক করা হয়, কিন্তু admin-এর ম্যানুয়াল adjustment একদম plain increment/decrement — ইউজারের ব্যালেন্স negative-এ চলে যেতে পারে, DB-তেও এটা আটকানোর কোনো constraint নেই।

### ~~১.৪ LtrBillingCron পুরনো (স্টেল) autoRenew তথ্য দিয়ে চার্জ করে~~ (ফিক্স হয়েছে)
**ফাইল:** `apps/backend/src/rentals/ltr-billing.cron.ts:36`

**Update:** ফিক্স হয়েছে — `expiresAt` claim সফল হওয়ার পরপরই transaction-এর ভেতরে `tx.rental.findUniqueOrThrow` দিয়ে fresh `autoRenew` পড়া হয় (outer batch snapshot না)। এখন false পেলে claim revert করে lapse path-এ পড়ে, ঠিক insufficient-balance case-এর মতো। নতুন টেস্ট (stale-snapshot race) যোগ করা হয়েছে।

Cron ব্যাচের শুরুতে একবার ডেটা fetch করে, তারপর পুরো ব্যাচ প্রসেস করার সময় সেই পুরনো ডেটা-ই ব্যবহার করে। ইউজার যদি ব্যাচ চলাকালীন auto-renew বন্ধ করে দেয়, তাও সেই hour-এ তাকে চার্জ করে ফেলবে।

### ~~১.৫ Rental cancel/finish/auto-renew — ব্যর্থ হলেও UI সাফল্য দেখায়~~ (ফিক্স হয়েছে)
**ফাইল:** `apps/frontend/src/components/RentalDetailModal.tsx:44`, `apps/frontend/src/components/RentalsClient.tsx:165`

**Update:** ফিক্স হয়েছে — চারটা handler-ই এখন M-6-এ প্রতিষ্ঠিত `mutate()` wrapper ব্যবহার করে (fail হলে toast দেখায়, throw করে)। Live dev stack-এ Playwright দিয়ে verify করা হয়েছে: cancel request জোর করে 500 করানো হলে toast দেখা যায় আর rental row অপরিবর্তিত থাকে; আসল cancel স্বাভাবিকভাবে কাজ করে।

Backend request response-এর `ok` চেক না করেই modal বন্ধ করে দেয় / list রিফ্রেশ করে। যেমন — কোড আসার ঠিক পরপরই কেউ cancel করতে চাইলে backend 400 error দেয়, কিন্তু ইউজার দেখে যেন কাজ হয়ে গেছে।

### ~~১.৬ OutboxDispatcherCron-এ row-level claim নেই (নতুন কোড, আজকেই লেখা)~~ (ফিক্স হয়েছে)
**ফাইল:** `apps/backend/src/events/outbox-dispatcher.cron.ts:38`

**Update:** ফিক্স হয়েছে — publish করার আগেই প্রতিটা row `updateMany({ where: { id, publishedAt: null } })` দিয়ে claim করা হয়; ব্যর্থ হলে (অন্য replica আগেই নিয়েছে) skip করে। broker down থাকলে claim revert হয় (`publishedAt: null`), পরের tick-এ retry হওয়ার জন্য। Live dev stack-এ test row insert করে claim+publish flow confirm করা হয়েছে।

একাধিক backend instance বা rolling-deploy-এর সময় দুইটা প্রসেস একই unpublished event একসাথে তুলে নিয়ে দুইবার publish করে ফেলতে পারে — মানে গ্রাহক দুইবার webhook/notification পেতে পারে।

---

## ২. Frontend UX বাগ

### ~~২.১ RentalsClient-এর background poll পুরনো filter দিয়ে ওভাররাইট করে~~ (ফিক্স হয়েছে)
**ফাইল:** `apps/frontend/src/components/RentalsClient.tsx:120`

**Update:** ফিক্স হয়েছে — "latest ref" প্যাটার্ন (`refetchRef`, প্রতি render-এ আপডেট হয়) ব্যবহার করে interval effect সবসময় সর্বশেষ filter দিয়ে fetch করে, কিন্তু interval নিজে restart হয় না। Live dev stack-এ Playwright দিয়ে verify করা হয়েছে — Long-term ট্যাবে সুইচ করার পর background poll-এর প্রতিটা রিকোয়েস্ট `type=long`-ই পাঠায়, পুরনো `short` না।

Background poll effect-এর dependency array খালি রাখা হয়েছে, তাই এটা সবসময় প্রথম render-এর tab/page/search মনে রাখে। ইউজার ট্যাব বদলালেও প্রতি ৩ সেকেন্ডে পুরনো ফিল্টারের ডেটা দিয়ে টেবিল overwrite হয়ে যায় (UI-তে ঠিক ট্যাব দেখালেও)।

### ~~২.২ AddFundsModal-এ transfer-এর ডাবল-সাবমিট গার্ড নেই~~ (ফিক্স হয়েছে)
**ফাইল:** `apps/frontend/src/components/AddFundsModal.tsx:66`

**Update:** ফিক্স হয়েছে — deposit-এর মতোই `transferring` state, disabled বাটন, আর label-swap ("Transferring…") যোগ করা হয়েছে, সাথে try/catch/finally। Live dev stack-এ Playwright দিয়ে verify করা হয়েছে — response delay করিয়ে rapid double-click simulate করে দেখা গেছে সার্ভারে ঠিক একটাই transfer request যায়।

Deposit-এ loading state/disabled বাটন আছে, কিন্তু transfer-এ নেই — ডাবল-ক্লিকে একই amount দুইবার ট্রান্সফার হয়ে যেতে পারে।

### ~~২.৩ Paginated list-এ out-of-order response protection নেই~~ (ফিক্স হয়েছে)
**Update:** ফিক্স হয়েছে — `usePaginatedList.ts` আর ৪টা dashboard component (Rentals/Wallet/Services/Payments) সবগুলোতে request-sequence ref (`requestIdRef`) যোগ করা হয়েছে; পুরনো response এলে সেটা ignore হয়। Live dev stack-এ Playwright দিয়ে verify করা হয়েছে — একটা delayed fake response (distinguishable marker সহ) inject করে দেখা হয়েছে সেটা শেষে স্ক্রিনে দেখা যায়নি, যদিও এটা নতুন response-এর পরে এসেছিল।

Rentals/Wallet/Services/Payments — এই সব লিস্টে দ্রুত পেজ পাল্টালে দেরিতে আসা পুরনো response নতুনটাকে ওভাররাইট করে ফেলতে পারে (কোনো AbortController/sequence-token নেই)।

### ~~২.৪ NotificationsBell — optimistic আপডেট, রোলব্যাক নেই~~ (ফিক্স হয়েছে)
**ফাইল:** `apps/frontend/src/components/dashboard/NotificationsBell.tsx:64`

**Update:** ফিক্স হয়েছে — আগের items/unreadCount capture করে রাখা হয়, PATCH ব্যর্থ হলে (বা network error হলে) সেই পুরনো state-এ ফিরিয়ে দেওয়া হয়। Live dev stack-এ Playwright দিয়ে verify করা হয়েছে — mark-all-read জোর করে 500 করানো হলে unread badge আবার "1" দেখায়, স্থায়ীভাবে ক্লিয়ার থাকে না।

PATCH রিকোয়েস্ট ফেইল করলেও UI ধরে নেয় সফল হয়েছে (unread count 0 দেখায়), পরের পোল না আসা পর্যন্ত ভুল অবস্থায় থাকে।

---

## ৩. Validation error shape সমস্যা

### ~~৩.১ একাধিক ফিল্ডের ভ্যালিডেশন এরর (array) বেশিরভাগ ফর্মে ঠিকভাবে দেখানো হয় না~~ (ফিক্স হয়েছে)

**Update:** ফিক্স হয়েছে — নতুন shared helper `apps/frontend/src/lib/errorMessage.ts` (`toErrorMessage`) তৈরি করে ৬টা ফর্মের ১১টা জায়গায় (Login/Signup/ResetPassword/AddFunds×2/TwoFactor×3/Webhook×3) বসানো হয়েছে; `mutate.ts`-ও এখন এই একই helper reuse করে। LoginForm-এর `TWO_FACTOR_REQUIRED` sentinel চেক অপরিবর্তিত রাখা হয়েছে। ৭টা নতুন ইউনিট টেস্ট + live verify — backend সত্যিই `message: [...]` array পাঠায় (নিশ্চিত করা হয়েছে সরাসরি API কল করে) আর সাধারণ single-string error path (ভুল login) ঠিকমতোই কাজ করছে।

Backend একসাথে একাধিক ফিল্ড ভুল হলে `message`-কে array হিসেবে পাঠায়। শুধু admin-এর `mutate.ts` এটা handle করে — Login/Signup/ResetPassword/AddFunds/TwoFactor/Webhook ফর্মগুলো `message`-কে সবসময় সাধারণ string ধরে নেয়, ফলে একাধিক এরর একসাথে হলে গোলমেলে টেক্সট দেখায়।

---

## ৪. Database — মিসিং ইনডেক্স (এখন সমস্যা না করলেও ডেটা বাড়ার সাথে সাথে ধীরে ধীরে খারাপ হবে)

| # | মডেল | সমস্যা |
|---|------|--------|
| ৪.১ | `Notification` | `[userId, readAt]` ইনডেক্স নেই — প্রতি ইউজারের জন্য প্রতি ২০ সেকেন্ডে পোল হয়, প্রতিবার পুরো স্ক্যান |
| ৪.২ | `Referral` | `createdAt` ইনডেক্স নেই — ঘণ্টায় ঘণ্টায় fraud cron পুরো টেবিল স্ক্যান করে |
| ৪.৩ | `User` | fraud cron-এর shared-signup-IP চেক পুরো ইউজার টেবিল স্ক্যান করে, কোনো time-window-ও নেই |
| ৪.৪ | `Transaction` | `rentalId` লুকানো আছে JSON `meta`-তে, ফলে refund lookup unindexed JSON স্ক্যান করে (এটা normalization সমস্যাও — আলাদা কলাম হওয়া উচিত) |
| ৪.৫ | `Transaction` | Admin overview-এর revenue query-তে কোনো covering index নেই |
| ৪.৬ | `User` | Admin Users list/export sort+search-এ কোনো index নেই |
| ৪.৭ | `FraudFlag` | "একই ইউজারের জন্য duplicate flag হবে না" — এই গ্যারান্টি শুধু কোডে আছে, DB constraint না, তাই race condition-এ duplicate flag তৈরি হতে পারে |

---

## সারসংক্ষেপ

- মোট **১৭টা** নতুন, real finding।
- সবচেয়ে জরুরি: **১.১ থেকে ১.৬** (টাকা/ডেটা সঠিকতা সংক্রান্ত)।
- এখনো কোনোটা ফিক্স করা হয়নি — এটা শুধু একটা তালিকা, পরবর্তী কাজের জন্য রেফারেন্স হিসেবে রাখা।
