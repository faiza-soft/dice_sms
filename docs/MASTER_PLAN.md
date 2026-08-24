# odoSMS — Business Logic ও সম্পূর্ণ প্রজেক্ট প্ল্যান

এই একটা ফাইলেই odoSMS প্রজেক্টের সবকিছু আছে — business logic থেকে শুরু করে requirement, architecture, security, testing, deployment পর্যন্ত পুরো ডকুমেন্টেশন সম্পূর্ণ আকারে (শুধু রেফারেন্স না, পুরো কনটেন্টসহ)। অন্য কোনো ফাইলে না গিয়ে শুধু এই ফাইল পড়েই পুরো প্রজেক্ট বোঝা সম্ভব।

---

# অংশ ১ — Business Logic

## ১.১ মূল বিজনেস মডেল

odoSMS একটা phone-number rental marketplace — ইউজার একটা নির্দিষ্ট সার্ভিসের (যেমন WhatsApp, Telegram, Facebook) জন্য একটা সাময়িক ফোন নম্বর ভাড়া নেয়, সেই নম্বরে আসা ভেরিফিকেশন কোড (SMS) দেখতে পায়, এবং তার জন্য নির্ধারিত মূল্য পরিশোধ করে। odoSMS নিজে টেলিকম ইনফ্রাস্ট্রাকচারের মালিক না — এটা একটা wholesale SMS supplier (backend provider)-এর কাছ থেকে পাইকারি দামে নম্বর কিনে, নিজের প্ল্যাটফর্মের মাধ্যমে খুচরা দামে বিক্রি করে। লাভ আসে পাইকারি খরচ ও খুচরা মূল্যের পার্থক্য থেকে।

## ১.২ মূল বিজনেস রুল: "কোড না পেলে চার্জ নেই"

এটাই পুরো সিস্টেমের কেন্দ্রীয় ভরসার ভিত্তি। একটা নম্বর ভাড়া নেওয়ার সময় ইউজারের ব্যালেন্স থেকে কোনো টাকা তাৎক্ষণিকভাবে কাটা হয় না। ব্যালেন্স কাটা হয় শুধুমাত্র তখনই যখন সেই নম্বরে প্রকৃতপক্ষে একটা ভেরিফিকেশন কোড এসে পৌঁছায়। যদি নির্ধারিত সময়সীমার (ডিফল্ট ৭ মিনিট) মধ্যে কোনো কোড না আসে, রেন্টাল স্বয়ংক্রিয়ভাবে মেয়াদোত্তীর্ণ (expired) হয়ে যায় এবং কোনো চার্জ কাটা হয় না।

**কেন এই নিয়ম**: এই ইন্ডাস্ট্রিতে নম্বর "ডেড" পাওয়া (কোনো কোড না আসা) একটা সাধারণ সমস্যা। ব্যালেন্স-হোল্ড না রেখে কেবল সফল ডেলিভারির উপর চার্জ করাটাই ইউজারের ঝুঁকি সম্পূর্ণভাবে সরিয়ে দেয়, এবং এটাই ইউজারকে বারবার প্ল্যাটফর্মে ফিরে আসতে বাধ্য করার মূল কারণ।

## ১.৩ রেন্টাল স্ট্যাটাস ও তার পরিবর্তন

প্রতিটা রেন্টাল নিচের যেকোনো একটা অবস্থায় থাকতে পারে, এবং একবার একটা টার্মিনাল অবস্থায় পৌঁছালে সেটা আর পরিবর্তন হয় না:

- **WAITING** — নম্বর অ্যাসাইন হয়েছে, কোডের জন্য অপেক্ষা চলছে। এটাই একমাত্র non-terminal অবস্থা।
- **RECEIVED** — কোড সফলভাবে এসে পৌঁছেছে। এই মুহূর্তেই ব্যালেন্স কাটা হয় এবং একটা ledger এন্ট্রি তৈরি হয়।
- **CANCELLED** — ইউজার নিজে থেকে বাতিল করেছে (শুধু WAITING অবস্থায় থাকা রেন্টাল বাতিল করা যায়; RECEIVED বা EXPIRED হয়ে যাওয়া রেন্টাল বাতিল করা যায় না)।
- **EXPIRED** — নির্ধারিত সময়ের মধ্যে কোনো কোড আসেনি।
- **FINISHED** — ইউজার নিজে থেকে "সম্পন্ন" হিসেবে চিহ্নিত করেছে (একই নম্বরে বারবার কোড আসার সুবিধা থাকা সার্ভিসের জন্য প্রযোজ্য)।

একটা ব্যাকগ্রাউন্ড ওয়ার্কার প্রতি ৩ সেকেন্ড অন্তর প্রতিটা WAITING রেন্টালের অবস্থা backend provider-এর কাছে চেক করে। এই পোলিং সরাসরি ইউজারের ব্রাউজার/অ্যাপ থেকে না হয়ে সার্ভার-সাইডে হয় — ইউজারের দিক থেকে শুধু নিজের ড্যাশবোর্ডে ইতিমধ্যে-আপডেট-হওয়া তথ্য রিফ্রেশ করা হয় মাত্র।

## ১.৪ মূল্য নির্ধারণ যুক্তি

প্রতিটা সার্ভিসের একটা নির্দিষ্ট খুচরা মূল্য (retail price) আছে, যা admin কর্তৃক নির্ধারিত। প্রতিটা সার্ভিস অন্তত একটা backend provider-এর সাথে একটা "provider mapping" রেকর্ডে যুক্ত থাকে, যেখানে সেই provider-এর কাছে ওই সার্ভিসের পাইকারি খরচ (wholesale cost) সংরক্ষিত থাকে। একটা রেন্টাল তৈরি করার সময় শুধুমাত্র retail price-ই ইউজারকে চার্জ করা হয়; provider-এর প্রকৃত খরচ কখনোই ইউজারের সাথে সরাসরি যুক্ত করা হয় না — এটা কেবল admin-এর মার্জিন হিসাব করার জন্য ব্যবহৃত হয়।

ইউজার চাইলে একটা "সর্বোচ্চ গ্রহণযোগ্য মূল্য" (max price) নির্ধারণ করে দিতে পারে — বর্তমান retail price যদি সেই সীমার বেশি হয়, রেন্টাল প্রত্যাখ্যাত হয়। এটা মূলত স্বয়ংক্রিয় স্ক্রিপ্ট/API ব্যবহারকারীদের জন্য একটা সুরক্ষা ব্যবস্থা, যাতে দাম হঠাৎ বেড়ে গেলে অপ্রত্যাশিত খরচ না হয়।

## ১.৫ সীমাবদ্ধতা (Concurrency Limit)

প্রতিটা ইউজার একাউন্টের একটা নির্দিষ্ট সংখ্যক (ডিফল্ট ২০টা) active (WAITING অবস্থায় থাকা) রেন্টাল একসাথে চালানোর সীমা আছে। এই সীমা অতিক্রম করার চেষ্টা করলে নতুন রেন্টাল প্রত্যাখ্যাত হয়। এই সীমা admin দ্বারা প্রতি-ইউজার ভিত্তিতে পরিবর্তনযোগ্য।

## ১.৬ ওয়ালেট ও লেজার লজিক

প্রতিটা ইউজারের একটা একক ব্যালেন্স (`balanceCents`, সবসময় পূর্ণসংখ্যা সেন্টে সংরক্ষিত — ভগ্নাংশ-সংক্রান্ত গণনার ভুল এড়ানোর জন্য) থাকে। ব্যালেন্সে যেকোনো পরিবর্তন একটা `Transaction` রেকর্ড তৈরি করে, যাতে থাকে: পরিবর্তনের ধরন (ডিপোজিট, ট্রান্সফার-ইন, ট্রান্সফার-আউট, রেন্টাল-চার্জ, রেন্টাল-রিফান্ড, রেফারেল-কমিশন, অ্যাডমিন-অ্যাডজাস্টমেন্ট), পরিমাণ, এবং পরিবর্তনের পরের চূড়ান্ত ব্যালেন্স। এই লেজার কখনো এডিট বা মুছে ফেলা হয় না — এটা একটা append-only history।

**ডিপোজিট প্রক্রিয়া**: ইউজার একটা নির্দিষ্ট পরিমাণ ডিপোজিটের অনুরোধ করলে, একটা ক্রিপ্টো পেমেন্ট গেটওয়ে পেমেন্ট ঠিকানা তৈরি করে এবং একটা "pending deposit" রেকর্ড সংরক্ষিত হয় (অবস্থা: waiting)। পেমেন্ট নিশ্চিত হওয়ার পর গেটওয়ে থেকে একটা webhook আসে, যার স্বাক্ষর (signature) যাচাই করার পরই ব্যালেন্স ক্রেডিট করা হয়। একই webhook দুইবার এলেও (নেটওয়ার্ক রিট্রাই ইত্যাদির কারণে যা স্বাভাবিক) ব্যালেন্স দ্বিতীয়বার ক্রেডিট হয় না — কারণ ইতিমধ্যে "finished" হয়ে যাওয়া একটা ডিপোজিট আবার প্রসেস করা হয় না।

**ট্রান্সফার প্রক্রিয়া**: একজন ইউজার আরেকজন ইউজারের কাছে (ইমেইল দিয়ে চিহ্নিত করে) নিজের ব্যালেন্স থেকে টাকা পাঠাতে পারে, তিনটা শর্তে — (ক) নিজের একাউন্টে "transfers enabled" টগল অন থাকতে হবে (ডিফল্টে বন্ধ, নিরাপত্তার জন্য), (খ) নিজেকে নিজে টাকা পাঠানো যাবে না, (গ) পর্যাপ্ত ব্যালেন্স থাকতে হবে। সফল ট্রান্সফার একটা atomic ডেটাবেস অপারেশন — প্রেরকের ব্যালেন্স কমা ও প্রাপকের ব্যালেন্স বাড়া একই সাথে ঘটে, দুটোরই আলাদা লেজার এন্ট্রি তৈরি হয়।

## ১.৭ অ্যাডমিন ব্যালেন্স সমন্বয়

Admin প্রয়োজনে কোনো ইউজারের ব্যালেন্স ম্যানুয়ালি বাড়াতে বা কমাতে পারে। প্রতিটা এমন সমন্বয় দুইভাবে রেকর্ড হয়: একটা সাধারণ `Transaction` লেজার এন্ট্রি (যা ইউজার নিজেও তার হিস্ট্রিতে দেখতে পায়), এবং একটা `AdminAuditLog` এন্ট্রি (যা কোন admin, কখন, কী কারণে এই কাজ করেছে তার প্রমাণ রাখে)। একইভাবে কোনো ইউজারকে ব্যান করা, রেন্টাল-সীমা পরিবর্তন করা — এই সব sensitive অ্যাডমিন অ্যাকশনই audit log-এ রেকর্ড হয়।

## ১.৮ ব্যবহারকারীর ভূমিকা ও অনুমতি

সিস্টেমে দুইটা ভূমিকা আছে — সাধারণ ব্যবহারকারী এবং অ্যাডমিন। কোনো ইউজারকে অ্যাডমিন বানানোর সিদ্ধান্ত একটা কেন্দ্রীয় কনফিগারেশনে (অনুমোদিত ইমেইল তালিকা) নির্ধারিত থাকে — লগইন করার সময় ইউজারের ইমেইল সেই তালিকায় থাকলে তাকে অ্যাডমিন হিসেবে সেশন দেওয়া হয়। এই অনুমতি যাচাই শুধু ইন্টারফেসে না, প্রতিটা সার্ভার-সাইড অনুরোধেও পুনরায় যাচাই করা হয় — অর্থাৎ ইন্টারফেসের সুরক্ষা বাইপাস করেও কেউ backend API-তে সরাসরি অননুমোদিত কাজ করতে পারবে না।

সাধারণ ইউজার: নিজের রেন্টাল/ওয়ালেট/প্রোফাইল দেখতে ও পরিচালনা করতে পারে। অ্যাডমিন: সার্ভিস তালিকা ও মূল্য নিয়ন্ত্রণ, সব ইউজারের ব্যালেন্স/স্ট্যাটাস নিয়ন্ত্রণ, provider-এর সক্রিয়তা নিয়ন্ত্রণ, সব লেনদেন পর্যবেক্ষণ — এই সবকিছু করতে পারে।

## ১.৯ API অ্যাক্সেস লজিক

odoSMS দুইটা ভিন্ন API পৃষ্ঠতল সরবরাহ করে, যাদের প্রমাণীকরণ পদ্ধতি সম্পূর্ণ আলাদা এবং একে অপরের সাথে বিনিময়যোগ্য না:

- **মূল সেশন-ভিত্তিক API** — ওয়েবসাইট/ড্যাশবোর্ডের নিজস্ব ব্যবহারের জন্য, লগইন সেশনের (JWT) মাধ্যমে প্রমাণীকৃত।
- **স্বয়ংক্রিয়করণ-বান্ধব API key ভিত্তিক API** — যারা নিজেদের স্ক্রিপ্ট/বট দিয়ে বাল্কে নম্বর রেন্ট করতে চায় তাদের জন্য। প্রতিটা ইউজার নিজের প্রোফাইল থেকে একটা API key তৈরি করতে পারে। এই key একবারই সম্পূর্ণ আকারে দেখানো হয় (তৈরি করার মুহূর্তে) — সিস্টেমে সবসময় শুধু তার একটা এনক্রিপ্টেড হ্যাশ সংরক্ষিত থাকে, মূল key কখনো ফিরিয়ে দেখানো যায় না।

## ১.১০ ব্যর্থতা ও ত্রুটির নিয়ম

প্রতিটা ব্যর্থতার একটা নির্দিষ্ট, পূর্বনির্ধারিত কারণ-কোড আছে (যেমন: অপর্যাপ্ত ব্যালেন্স, অজানা সার্ভিস, সর্বোচ্চ-মূল্য অতিক্রম, সীমার বেশি সক্রিয় রেন্টাল, নিষিদ্ধ একাউন্ট)। কোনো অভ্যন্তরীণ সিস্টেম ত্রুটি (যেমন backend provider-এর সাথে সংযোগ বিচ্ছিন্ন হওয়া) কখনো ইউজারের কাছে raw/technical বার্তা হিসেবে পৌঁছায় না — সবসময় একটা পরিষ্কার, পূর্বনির্ধারিত বার্তায় রূপান্তরিত হয়।

## ১.১১ রেফারেল লজিক (দ্বিতীয় ধাপে চালু হবে)

প্রতিটা ইউজারের নিজস্ব একটা রেফারেল কোড থাকে। কেউ সেই কোড ব্যবহার করে সাইন আপ করলে তারা "referred by" সম্পর্কে যুক্ত হয়ে যায়। রেফারকারী তার রেফার করা ইউজারের প্রতিটা সফল রেন্টাল-খরচের একটা নির্দিষ্ট শতাংশ (৫%) কমিশন হিসেবে পাবে, প্রতি রেফারেলে একটা সর্বোচ্চ সীমা ($1000) পর্যন্ত, ৪০ দিনের attribution window-এর মধ্যে। নিজের নিজেকে রেফার করা (একই ব্যক্তি একাধিক একাউন্ট খুলে) সনাক্ত ও নিষিদ্ধ করার একটা ব্যবস্থা থাকবে (IP/device fingerprint ভিত্তিক)। এই সম্পূর্ণ ফিচারটা প্রথম সংস্করণে সক্রিয় না — পরিকল্পিত দ্বিতীয় ধাপে যুক্ত হবে।

## ১.১২ Provider নির্বাচন লজিক

প্রতিটা রেন্টাল অনুরোধ একটা কেন্দ্রীয় "provider router"-এর মাধ্যমে যায়, যেটা নির্ধারণ করে বর্তমানে কোন backend supplier ব্যবহার করা হবে। এই স্তরটা এমনভাবে ডিজাইন করা যাতে ভবিষ্যতে একাধিক supplier একসাথে সক্রিয় রাখা যায় এবং একটা supplier ব্যর্থ হলে স্বয়ংক্রিয়ভাবে আরেকটাতে চলে যাওয়া যায় — কোনো একটা মাত্র সরবরাহকারীর উপর সম্পূর্ণ নির্ভরশীলতা যেন কখনো তৈরি না হয়, সেটাই এই লজিকের মূল উদ্দেশ্য। বর্তমান সিদ্ধান্ত: SMS-Man প্রাইমারি, 5sim.net সেকেন্ডারি/ফেইলওভার, GrizzlySMS শুধু নির্দিষ্ট নিশ সার্ভিসের (Telegram/Discord টাইপ) জন্য ফলব্যাক।

---

# অংশ ২ — সম্পূর্ণ প্রজেক্ট প্ল্যান

প্রতিটা সেকশনের স্ট্যাটাস প্লেইন টেক্সটে লেখা: **সম্পন্ন**, **আংশিক**, **বাকি**, অথবা **দ্বিতীয় ধাপ**।

## ২.১ Requirement Analysis — সম্পন্ন

**প্রজেক্ট**: odosms.com (SMS/OTP Virtual Number Rental Marketplace)। **মডেল**: reseller-frontend, wholesale SMS API-এর উপর ভিত্তি করে।

**ব্র্যান্ড ও স্কোপ সিদ্ধান্ত**: চূড়ান্ত ব্র্যান্ড নাম odosms.com। লক্ষ্য হলো সম্পূর্ণ ফিচার-প্যারিটি একটা প্ল্যাটফর্ম বানানো, পুরো সার্ভিস ক্যাটালগ দিন-১ থেকেই টার্গেট করে।

**টেক স্ট্যাক (চূড়ান্ত)**:
- Backend wholesale provider: SMS-Man (প্রাইমারি) + 5sim.net (সেকেন্ডারি/ফেলওভার) + GrizzlySMS (নিশ-ফলব্যাক)
- Backend Core API: NestJS (TypeScript)
- Database: PostgreSQL
- Queue/Async: Message Broker (RabbitMQ) + Redis-ভিত্তিক scheduled-job queue
- Web Frontend: Next.js
- Mobile App Backend/BFF: Express.js (মোবাইল ক্লায়েন্ট React Native ধরে নেওয়া হয়েছে)

### আর্কিটেকচার ওভারভিউ

```
                         ┌─────────────────────┐
                         │   Next.js (Web)      │  ← User dashboard + Admin panel + Public pages
                         └──────────┬───────────┘
                                    │ REST/GraphQL
                         ┌──────────▼───────────┐
        ┌───────────────►   NestJS Core API      │◄───────────────┐
        │                │  (Auth/Rental/Wallet/  │                │
        │                │   Referral/Provider)   │                │
        │                └──────────┬────────────┘                │
        │                           │                              │
┌───────┴────────┐        ┌─────────▼─────────┐         ┌──────────┴────────┐
│  Express.js     │        │  RabbitMQ (broker) │         │  PostgreSQL        │
│  Mobile BFF API  │        │  domain events:    │         │  primary datastore │
│  (React Native   │        │  rental.created     │         └────────────────────┘
│   app consumes)  │        │  sms.received       │
└──────────────────┘        │  payment.confirmed  │         ┌────────────────────┐
                             │  webhook.deliver     │◄───────┤  Redis + BullMQ     │
                             └──────────┬───────────┘         │  scheduled/delayed  │
                                        │                      │  jobs: LTR renew,   │
                             ┌──────────▼───────────┐          │  rental-expiry,     │
                             │  Worker services        │        │  polling, retry     │
                             │  (SMS polling, webhook   │        └────────────────────┘
                             │   delivery, LTR billing)│
                             └──────────┬───────────┘
                                        │
                         ┌──────────────▼──────────────┐
                         │  Provider Abstraction Layer   │
                         │  (SMS-Man / 5sim adapter)     │
                         └───────────────────────────────┘
```

**RabbitMQ বনাম Redis/BullMQ — কেন দুটোই লাগবে**:
- **RabbitMQ** = ডোমেইন ইভেন্ট/মেসেজ ব্রোকার — সার্ভিসগুলোর মধ্যে async কমিউনিকেশন (`rental.created` → webhook worker শোনে, `sms.received` → notification service শোনে)।
- **Redis + BullMQ** = সময়-ভিত্তিক/delayed/retry job (৩ সেকেন্ড পোলিং, ৭ মিনিট পর rental auto-expire, LTR-এর daily renewal cron, webhook retry backoff ১৫সে × ৮বার)। এই ধরনের delayed scheduling RabbitMQ-তে কষ্টকর, BullMQ-তে নেটিভ সাপোর্ট আছে। Redis একই সাথে caching ও rate-limiting-এর জন্যও ব্যবহৃত হয়।

### ফাংশনাল রিকোয়ারমেন্ট — Web

- **Auth & Account**: Signup/Login (email+password), email verification, password reset, new-IP login confirmation টগল।
- **SMS Verification Core**: Service search, advanced options (area code/carrier/number/duration), Rent Number → live rented-numbers table (status/countdown/cancel/keep/finish/extra-activation), pagination।
- **Rental History + Spending Stats**: Filter/search, ৩৬৫ দিন হিস্ট্রি, day-wise aggregate stats।
- **Wallet**: Balance card, Deposit (crypto gateway), Transfer (email + confirm dialog + disable-toggle), Payment History + Invoice PDF।
- **Referral Program**: Unique link, ৫% কমিশন/successful SMS, $1000 cap/referral, ৪০-দিন attribution, self-referral abuse-ban।
- **Services Catalog + Suggest New Service**: Name/Code/Price/LTR-daily-price/Multiple-SMS/Rent-minutes টেবিল; পাবলিক সাজেশন ফর্ম।
- **Profile/Settings**: Password change, rental limit indicator, API key generate/regenerate, webhook URL + test button।
- **Public Pages**: Features, Pricing, Dynamic-pricing-explainer, API Docs, Privacy Policy, Terms, News/Blog।

### ফাংশনাল রিকোয়ারমেন্ট — Mobile App (দ্বিতীয় ধাপ)

Express.js BFF-এর মাধ্যমে React Native অ্যাপ: Login/Signup, Push Notifications (নতুন SMS কোড এলে সাথে সাথে push — এটাই ওয়েবের চেয়ে সবচেয়ে বড় differentiator), Rent Number ফ্লো, Rented Numbers লাইভ ভিউ + one-tap copy, Wallet (crypto QR স্ক্যান সাপোর্ট), History/Referral/Profile, অফলাইন resilience। Express.js BFF NestJS core-এর সরাসরি প্রক্সি না — মোবাইলের জন্য রেসপন্স shape অপ্টিমাইজ করে, push-token রেজিস্ট্রেশন হ্যান্ডল করে, app-version gating করে।

### পাবলিক API (sms-activate-compatible)

| Action | কাজ |
|---|---|
| `getBalance` | ব্যালেন্স রিটার্ন |
| `getNumber` | নম্বর রেন্ট (service, max_price, areas, carriers, number, duration) |
| `getStatus` | কোড/স্ট্যাটাস পোল (৩সে ইন্টারভাল) |
| `setStatus` | Cancel(8)/Finish(6)/Ban রিপোর্ট |
| `keep` | নম্বর simulate-used |
| `getExtraActivation` | দ্বিতীয় কোড রিকোয়েস্ট |
| `getNumber?duration=` | LTR রিকোয়েস্ট |
| `api/ltrs` | active LTR লিস্ট |
| `setAutoRenew` | LTR auto-renew টগল |
| `getPricesVerification` / `getPrices` | প্রাইস ম্যাপিং |
| `transfer` (POST) | API ব্যালেন্স ট্রান্সফার |
| `info` | account info |
| Webhook | HMAC-signed POST, non-2xx হলে ১৫সে×৮ retry |

Concurrency default: ২০ active rental/ইউজার।

### অ্যাডমিন-সাইড রিকোয়ারমেন্ট

Service/Pricing management, Dynamic pricing config, User management, Fraud/Risk Dashboard, Provider account monitoring + failover config, Payment reconciliation, Referral payout approval, CMS, Support integration।

### সিস্টেম রিকোয়ারমেন্ট (Non-Functional)

**পারফরম্যান্স**: ৩-সেকেন্ড পোলিং হাজার হাজার active rental-এ স্কেল করতে হবে; NestJS API রেসপন্স p95 < ৩০০ms টার্গেট।
**স্কেলেবিলিটি**: NestJS core modular monolith হিসেবে শুরু, PostgreSQL read-replica ভবিষ্যতে।
**Availability**: টার্গেট ৯৯.৫%+ uptime, RabbitMQ ও Redis clustered/HA মোডে, multi-provider failover।
**সিকিউরিটি**: NestJS Guards + Passport JWT, class-validator DTO validation, API key hashing, Webhook HMAC-SHA256, Rate limiting, PostgreSQL transaction-এ row-level lock, Helmet.js + CORS।
**Observability**: structured JSON logging, OpenTelemetry ট্রেসিং, Sentry error tracking, Prometheus + Grafana।
**Data Privacy**: Privacy Policy, log retention পলিসি, ১৩+ বয়স-গেট।

### অতিরিক্ত/অ্যাডভান্সড সফটওয়্যার রিকোয়ারমেন্ট

| ক্যাটাগরি | টুল | কেন লাগবে |
|---|---|---|
| Containerization | Docker + Docker Compose | প্রতিটা সার্ভিস আইসোলেটেড কন্টেইনারে, dev/staging/prod কনসিস্টেন্সি |
| Orchestration | Docker Swarm/K3s (স্কেল বাড়লে) | মাল্টি-ওয়ার্কার দরকার হলে |
| Reverse Proxy | Nginx/Traefik | রাউটিং, SSL termination, load balancing |
| ORM | Prisma | স্কিমা মাইগ্রেশন, type-safety |
| API Documentation | Swagger/OpenAPI | auto-doc জেনারেশন |
| CI/CD | GitHub Actions | Test → Build → Deploy pipeline |
| Testing | Jest, Playwright, Supertest | |
| Code Quality | ESLint + Prettier + Husky | |
| Secrets Management | .env + Vault (স্কেল বাড়লে) | |
| Payment Gateway | NOWPayments/CoinPayments | |
| Email | Postmark/SendGrid | |
| Push Notification | Firebase Cloud Messaging | মোবাইল push-এর জন্য |
| PDF Generation | Puppeteer | ইনভয়েস জেনারেশন |
| Search | PostgreSQL full-text → Meilisearch/Typesense (স্কেলে) | সার্ভিস সার্চ |
| CDN/WAF | Cloudflare | |
| Infra as Code | Terraform (ভবিষ্যতে) | মাল্টি-সার্ভার হলে |

### Provider Abstraction Layer — কীভাবে ইমপ্লিমেন্ট

একটা `ProviderModule` — `ProviderAdapter` ইন্টারফেস define করে (`getNumber()`, `getStatus()`, `cancel()`, `getPrices()`)। `SmsManAdapter`, `FiveSimAdapter`, `GrizzlySmsAdapter` — এই ক্লাসগুলো ইন্টারফেস ইমপ্লিমেন্ট করে। `ProviderRouterService` — কোন adapter কল হবে রিয়েল-টাইমে ঠিক করে, ব্যর্থ হলে পরের provider-এ ফলব্যাক।

### ডেটা মডেল (PostgreSQL, উচ্চ-স্তরে)

`users` (id, email, password_hash, balance_cents, api_key_hash, rental_limit, referral_code, referred_by_id, push_token, created_at), `services` (id, name, code, base_price_cents, ltr_daily_price_cents, multiple_sms, rent_minutes, is_active), `provider_service_map` (service_id, provider_id, provider_service_code, provider_cost_cents), `rentals` (id, user_id, service_id, provider_id, provider_activation_id, phone_number, status_enum, cost_cents, area_code, carrier, is_ltr, auto_renew, expires_at, created_at), `sms_codes` (id, rental_id, code, full_text, received_at), `transactions` (id, user_id, type_enum, amount_cents, balance_after_cents, meta_json, created_at), `referrals` (id, referrer_id, referred_id, total_earned_cents, created_at), `webhooks` (id, user_id, url, secret_hash, is_active), `provider_accounts` (id, provider_name, api_key_encrypted, live_balance_cents, priority, is_active, health_status), `push_devices` (id, user_id, device_token, platform_enum), `admin_audit_log` (id, admin_id, action, target, meta_json, created_at)। টাকা সবসময় integer cents-এ রাখা হয়।

### ঝুঁকি বিশ্লেষণ

এই পুরো ইন্ডাস্ট্রি নিজেই অস্থিতিশীল — অল্প সময়ের মধ্যে দুইটা বড় প্লেয়ার হারিয়ে গেছে (একটা পুরনো প্ল্যাটফর্ম বন্ধ, তার backend supplier-ও বন্ধ)। তথাকথিত "উত্তরসূরি" সার্ভিসটাই exit-scam/রিব্র্যান্ড অভিযোগে অভিযুক্ত (নিরাপত্তা ভেন্ডরদের ব্ল্যাকলিস্টে ট্রাস্ট স্কোর মাত্র ৩৫/১০০, পুরনো ইউজারদের ব্যালেন্স ট্রান্সফার হয়নি) — তাই সেটা সম্পূর্ণ এড়িয়ে চলা হচ্ছে। **সিদ্ধান্ত**: SMS-Man প্রাইমারি (সবচেয়ে ভালো রেপুটেশন), 5sim.net সেকেন্ডারি (সস্তা কিন্তু reliability কমপ্লেইন আছে), GrizzlySMS শুধু নিশ-ফলব্যাক। **শিক্ষা**: এই ইন্ডাস্ট্রিতে কোনো একটা backend-এর উপর দীর্ঘমেয়াদী আস্থা রাখা ঠিক না — Provider Abstraction Layer শুধু "ভালো আর্কিটেকচার" না, এটা অস্তিত্বের প্রশ্ন। অন্যান্য ঝুঁকি: single-provider dependency, margin squeeze (dynamic pricing engine দরকার), payment/banking risk (crypto-first স্ট্র্যাটেজি), legal/abuse exposure (Fraud Dashboard জরুরি), referral abuse (fingerprint-ভিত্তিক ডিটেকশন), App Store/Play Store নীতি-ঝুঁকি (PWA/APK-direct বিকল্প বিবেচনা), RabbitMQ+Redis dual-broker অপারেশনাল জটিলতা।

## ২.২ Project Scope — সম্পন্ন

| প্রথম সংস্করণে (In Scope) | দ্বিতীয় ধাপে (Out of Scope) |
|---|---|
| Website (landing+auth+legal pages) | Referral marketing page, Status page |
| Client Dashboard (rent/wallet/history/profile) | Referrals dashboard page, LTR UI |
| Admin Dashboard (overview/services/users/providers/payments) | Fraud dashboard, CMS, full Settings |
| Legacy sms-activate-compatible API | Full Swagger-first public API docs polish |
| Single active provider (dev-এ mock) | Multi-provider auto-failover activation |
| Mobile BFF scaffold (Express) | পূর্ণাঙ্গ Mobile App (React Native) |

নতুন যেকোনো ফিচার চাইলে সেটা নতুন Phase হিসেবে যোগ হবে, চলমান MVP স্কোপে জোর করে ঢোকানো হবে না।

## ২.৩ User Roles & Permissions — আংশিক (কোডে বাস্তবায়িত, আলাদা ডকুমেন্ট নাই)

| Role | দেখতে পারে | করতে পারে |
|---|---|---|
| Guest (unauthenticated) | Website, Pricing, Login/Signup | সাইনআপ |
| User (`role: user`) | `/dashboard`, `/wallet`, `/history`, `/profile` | নম্বর রেন্ট, ওয়ালেট ডিপোজিট/ট্রান্সফার, নিজের API key জেনারেট |
| Admin (`role: admin`) | সবকিছু + `/admin/*` | সার্ভিস add/edit, ইউজার balance/ban ম্যানেজ, provider active/inactive টগল, সব transaction দেখা |

**Enforcement — দুই লেয়ারে**: (এক) Frontend `proxy.ts` — UX-লেভেল রিডাইরেক্ট। (দুই) Backend `JwtAuthGuard` + `RolesGuard` + `@Roles('admin')` — আসল সিকিউরিটি বাউন্ডারি, frontend guard বাইপাস করলেও API রিজেক্ট করবে।

## ২.৪ User Flow ও Business Workflow — আংশিক

**Signup → Rent → Receive flow**: `/signup` → email+password → JWT issue → httpOnly cookie সেট → `/dashboard`-এ রিডাইরেক্ট → সার্ভিস সিলেক্ট → "Rent Number" → balance চেক → provider থেকে নম্বর অ্যাসাইন → status `WAITING` → background worker প্রতি ৩ সেকেন্ডে পোল → কোড এলে status `RECEIVED` + balance debit + RabbitMQ ইভেন্ট পাবলিশ → এক্সপায়ার হয়ে গেলে (৭ মিনিট) কোড না এলে status `EXPIRED`, কোনো চার্জ নেই।

**Edge cases**: Insufficient balance → `NOT_ENOUGH_BALANCE`; Unknown service → `BAD_SERVICE`; Too many active rentals → `TOO_MANY_ACTIVE_RENTALS`; Banned user login → Unauthorized; Invalid/replayed webhook → HMAC verify fail বা idempotency চেক।

সম্পূর্ণ visual flow diagram এবং Wallet/Admin-এর জন্য একই মানের ডকুমেন্টেশন এখনো বাকি।

## ২.৫ Project Planning ও Timeline (সম্পূর্ণ Phase-by-Phase) — সম্পন্ন

**স্ট্যাক**: NestJS + PostgreSQL + RabbitMQ + Redis/BullMQ + Next.js + Express.js + React Native।

**Phase 0 — Strategy & Foundation (সপ্তাহ ১-২)**: Differentiation সিদ্ধান্ত সমাধান হয়ে গেছে (exact-parity ক্লোন)। বাকি: Legal entity রেজিস্ট্রেশন, Terms/Privacy/Refund Policy ড্রাফট, Backend wholesale provider-এ (SMS-Man+5sim+GrizzlySMS) API একাউন্ট+sandbox টেস্ট, Infra সিদ্ধান্ত (existing VPS capacity চেক), ব্র্যান্ডিং, মোবাইল ফ্রেমওয়ার্ক কনফার্মেশন, App Store/Play Store নীতি-ঝুঁকি যাচাই। Tech stack চূড়ান্ত হয়ে গেছে। Exit criteria: legal entity + primary provider account + infra decision + mobile framework কনফার্ম।

**Phase 1 — Core Infra & DevOps Bootstrap (সপ্তাহ ২-৩)**: Docker Compose সেটআপ (PostgreSQL, RabbitMQ, Redis), NestJS প্রজেক্ট স্ক্যাফোল্ড, Prisma সেটআপ+মাইগ্রেশন, `@nestjs/swagger` ইন্টিগ্রেশন, RabbitMQ transporter কনফিগ, BullMQ+Redis সেটআপ, GitHub Actions CI, ESLint/Prettier/Husky। Exit criteria: `docker-compose up` দিয়ে পুরো ইনফ্রা একসাথে ওঠে, health-check এন্ডপয়েন্ট কাজ করে।

**Phase 2 — Core Backend Business Logic (সপ্তাহ ৪-৭)**: AuthModule (signup/login/JWT/refresh), Provider Abstraction Layer + SmsManAdapter, RentalModule (rent/status/cancel/keep), WalletModule (ledger, atomic balance), BullMQ polling+expiry worker, Rate limiting। Exit criteria: curl দিয়ে সম্পূর্ণ end-to-end (সাইনআপ→রেন্ট→কোড রিসিভ→ব্যালেন্স কাটা) ভেরিফাইড।

**Phase 3 — Wallet & Payments (সপ্তাহ ৮-৯)**: Crypto gateway ইন্টিগ্রেশন+webhook, Transfer ফিচার, Payment History+Invoice PDF। Exit criteria: রিয়েল ছোট ক্রিপ্টো ডিপোজিট টেস্ট→ব্যালেন্স আপডেট ভেরিফাইড।

**Phase 4 — Web Frontend (সপ্তাহ ৬-১০, Phase 2-এর সাথে parallel)**: Next.js সেটআপ, Login/Signup/Dashboard/History/Wallet/Referral/Services/Profile পেজ। Exit criteria: রিয়েল ইউজার ব্রাউজার থেকে পুরো ফ্লো সম্পন্ন করছে।

**Phase 5 — Public API + Webhooks (সপ্তাহ ১০-১১)**: sms-activate কম্প্যাটিবল এন্ডপয়েন্ট পাবলিশ, API key ম্যানেজমেন্ট, Webhook delivery worker, API ডকুমেন্টেশন পেজ। Exit criteria: এক্সটার্নাল sms-activate-compatible স্ক্রিপ্ট সরাসরি কাজ করছে।

**Phase 6 — Mobile App (সপ্তাহ ১১-১৫)**: Express.js BFF স্ক্যাফোল্ড, FCM ইন্টিগ্রেশন, React Native স্ক্যাফোল্ড, মূল স্ক্রিন, one-tap copy, offline-cache, Store সাবমিশন। Exit criteria: মোবাইল অ্যাপে পুরো রেন্টাল ফ্লো + push নোটিফিকেশন কাজ করছে।

**Phase 7 — LTR (সপ্তাহ ১৬-১৭)**: LTR রেন্টাল ফ্লো + daily billing cron, Auto-renew টগল, `api/ltrs` এন্ডপয়েন্ট। Exit criteria: LTR নম্বর ৭ দিন সচল থেকে সঠিক দৈনিক বিলিং।

**Phase 8 — Referral Program (সপ্তাহ ১৮)**: রেফারেল লিংক, ৫% কমিশন লজিক, self-referral abuse ডিটেকশন, Earnings ড্যাশবোর্ড।

**Phase 9 — Admin Panel (সপ্তাহ ৮-২০, parallel)**: Service/Pricing management, Dynamic pricing config, User management, Fraud/Risk Dashboard, Provider monitoring, Payment reconciliation, Referral payout approval, CMS। Exit criteria: non-engineer টিম মেম্বার প্রাইস আপডেট/ইউজার ব্যান করতে পারছেন।

**Phase 10 — Security, Multi-Provider Failover & Hardening (সপ্তাহ ২১-২২)**: 5sim/GrizzlySMS adapter অ্যাক্টিভেট+auto-failover টেস্ট, RabbitMQ+Redis HA কনফিগ, Rate limiting+WAF ফাইনাল, Webhook/API-key সিকিউরিটি অডিট, Load test, Observability ফাইনাল। Exit criteria: প্রাইমারি provider বন্ধ থাকা অবস্থাতেও রেন্টাল সেকেন্ডারি provider দিয়ে সফল।

**Phase 11 — Closed Beta (সপ্তাহ ২৩-২৪)**: সীমিত ইউজার দিয়ে রিয়েল ট্রাফিক টেস্ট, feedback+বাগ ফিক্স, প্রাইসিং vs actual margin ভেরিফাই।

**Phase 12 — Public Launch & Marketing (সপ্তাহ ২৫+)**: SEO পেজ পাবলিশ, কমিউনিটি চ্যানেল, Referral পাবলিক, Mobile app store লিস্টিং, ক্রস-প্রোমোশন, launch-পরবর্তী ডেইলি মনিটরিং।

**Phase 13 — Post-Launch Iteration (চলমান)**: চতুর্থ backend provider যোগ, মার্জিন অপ্টিমাইজেশন, সার্চ ইঞ্জিন আপগ্রেড, প্রয়োজনে Kubernetes মাইগ্রেশন।

**টাইমলাইন সারাংশ**:

| Phase | সম্পূর্ণ হওয়ার আনুমানিক সপ্তাহ |
|---|---|
| 0. Strategy & Foundation | ২ |
| 1. DevOps Bootstrap | ৩ |
| 2. Core Backend | ৭ |
| 3. Wallet & Payments | ৯ |
| 4. Web Frontend | ১০ |
| 5. Public API + Webhooks | ১১ |
| 6. Mobile App | ১৫ |
| 7. LTR | ১৭ |
| 8. Referral | ১৮ |
| 9. Admin Panel | (parallel, ~২০) |
| 10. Security/Failover | ২২ |
| 11. Closed Beta | ২৪ |
| 12. Public Launch | ২৫ |

**মোট**: আনুমানিক ৬-৭ মাস single/small টিমে, টিম স্প্লিট করে parallel চালালে ৪.৫-৫ মাসে নামানো সম্ভব।

**২-সপ্তাহ MVP সংস্করণ (বাস্তবে অনুসরণ করা হয়েছে)**: উপরের ফুল-স্কোপ প্ল্যানের বদলে বাস্তবে একটা টাইট ২-সপ্তাহের MVP স্প্রিন্ট চালানো হয়েছে — Day ১-২ ইনফ্রা+Auth, Day ৩-৪ Provider+Rentals, Day ৫-৬ Wallet, Day ৭-৮ Client Dashboard ওয়্যারিং, Day ৯-১০ Admin Dashboard ওয়্যারিং, Day ১১ Landing Page, Day ১২ Legacy API, Day ১৩ QA (Docker-এ তুলে end-to-end যাচাই), Day ১৪ Production Deployment (বাকি)। মোবাইল অ্যাপ, LTR, Referral, Multi-provider failover সক্রিয়করণ — সবকিছু এই MVP-এর পরে দ্বিতীয় ধাপে।

## ২.৬ UI/UX পরিকল্পনা (সম্পূর্ণ পেজ-বাই-পেজ) — সম্পন্ন

### Website — `apps/frontend/src/app/(public)`

প্রতিটা পেজ **MVP** অথবা **দ্বিতীয় ধাপ** ট্যাগ করা:

**১. Home/Landing (`/`) — MVP**: Header/Nav (Logo, Features/Pricing/API/Login/Sign Up), Hero (headline+CTA+মকআপ), Trust bar, How It Works (৪-ধাপ visual), Feature highlights (৪-৬ কার্ড), Popular services preview, Pricing teaser, Developer callout, FAQ preview, Final CTA, Footer (Company/Product/Support)।

**২. Pricing (`/pricing`) — MVP**: হেডার, লাইভ সার্চ/ফিল্টার, প্রাইস টেবিল, Dynamic pricing নোট, CTA।

**৩. Login (`/login`) — MVP**: Email+password ফর্ম, Forgot-password লিংক, Signup-এ সুইচ, `?redirect=` কোয়েরি প্যারাম honor করা।

**৪. Signup (`/signup`) — MVP**: Email/password/confirm, referral code (ঐচ্ছিক), Terms checkbox+বয়স-গেট, Login-এ সুইচ।

**৫. Forgot Password (`/forgot-password`) — MVP**: Email ইনপুট → "check your email" কনফার্মেশন।

**৬. Reset Password (`/reset-password`) — MVP**: New password+confirm, URL থেকে reset token পড়া।

**৭. Contact (`/contact`) — MVP**: Support email, live chat, Telegram লিংক, contact ফর্ম।

**৮. Privacy Policy (`/privacy-policy`) — MVP**: Introduction, Consent, Information We Collect, How We Use Your Information, Log Files, Cookies & Web Beacons, Children's Information, Contact Us।

**৯. Terms & Conditions (`/terms`) — MVP**: Modification of Terms, Prohibited Activities, Accounts, Phone Numbers, Purchases/Cancellation/Refunds, Additional Purchases & Payments, 3DS Agreement, Wallet Transfers, Referral Program, Delivery, Warranties Disclaimer, Severability Clause, Contact Us।

**১০. Features (`/features`) — দ্বিতীয় ধাপ** (MVP-তে Home-এর ভেতরেই): Overview headline, feature deep-dives, CTA।

**১১. API/Developers (`/api`) — দ্বিতীয় ধাপ** (MVP-তে Swagger লিংক): Intro, endpoint reference টেবিল, curl উদাহরণ, webhook docs, rate limits।

**১২. FAQ (`/faq`) — দ্বিতীয় ধাপ**: Billing, Account & Security, API, Refunds — ক্যাটেগরি-ভিত্তিক accordion।

**১৩. About Us (`/about`) — দ্বিতীয় ধাপ**: Mission/vision, story, contact CTA।

**১৪. Referral Program marketing (`/referral`) — দ্বিতীয় ধাপ**: কমিশন%, cap, attribution window, CTA।

**১৫. Status (`/status`) — দ্বিতীয় ধাপ**: পাবলিক uptime/provider-health পেজ।

**১৬. 404 (`not-found.tsx`) — MVP**: সিম্পল "page not found" + home লিংক।

### Client Dashboard — `apps/frontend/src/app/(client)`

**A1. SMS Verifications (`/dashboard`) — MVP**: Rent Number panel (service search, live price), Advanced options (area code/carrier/number/duration), Renting cost+CTA, Rented Numbers table (ID/Service/Phone/Code/Cost/Status/countdown/actions), Empty state, History-তে লিংক।

**A2. Rental History & Stats (`/history`) — MVP**: Rentals ট্যাব (filterable table), Stats ট্যাব (day-wise aggregate)।

**A3. Wallet (`/wallet`) — MVP**: Balance card, Deposit ট্যাব (crypto), Transfer ট্যাব (email+amount+confirm+disable-toggle), Payment History ট্যাব (Invoice বাটন সহ)।

**A4. Referrals (`/referrals`) — দ্বিতীয় ধাপ**: Referral link+copy, Program terms, Earnings table।

**A5. Profile & Security (`/profile`) — MVP**: Account info, Rental limit+New-IP toggle, API key display+regenerate (MVP-তেই প্রয়োজন কারণ Legacy API MVP স্কোপে), Webhook config (দ্বিতীয় ধাপ)।

### Admin Dashboard — `apps/frontend/src/app/(admin)`

**B1. Overview (`/admin`) — MVP**: Stat cards (total users, active rentals, today's revenue, primary provider balance), Recent activity feed, Provider health widget।

**B2. Services & Pricing (`/admin/services`) — MVP**: Services table, Add/Edit modal, Provider-cost mapping, Suggested Services queue (দ্বিতীয় ধাপ)।

**B3. Users (`/admin/users`) — MVP**: Users table, User detail view (balance adjust, ban/unban, rental-limit override, audit log)।

**B4. Providers (`/admin/providers`) — MVP**: Provider accounts (SMS-Man/5sim/GrizzlySMS — balance/priority/health/active toggle), Manual failover। মাল্টি-provider আর্কিটেকচার একটা hard requirement বলেই এই পেজ দিন-১ থেকে আছে, একটামাত্র live provider থাকলেও।

**B5. Payments (`/admin/payments`) — MVP**: Transactions table (filterable), Manual adjustment tool, Invoice records।

**B6. Fraud & Risk (`/admin/fraud`) — দ্বিতীয় ধাপ**: Suspicious-pattern alerts, Chargeback tracker। MVP fallback: `/admin/users`-এ বেসিক ban/adjust আছে।

**B7. Referral Payouts (`/admin/referrals`) — দ্বিতীয় ধাপ**: Earnings table, Abuse review queue।

**B8. Content/CMS (`/admin/cms`) — দ্বিতীয় ধাপ (banner টগল MVP-lite)**: Announcement banner (একটা টেক্সট ফিল্ড+টগল, ডিপ্লয় ছাড়াই সাইট-ওয়াইড নোটিশ দেওয়ার জন্য), Static page editor ও News/blog দ্বিতীয় ধাপে।

**B9. Settings (`/admin/settings`) — MVP (ন্যূনতম)**: Admin team ম্যানেজমেন্ট, General site settings। Dynamic pricing engine কনফিগ দ্বিতীয় ধাপে।

## ২.৭ System Architecture (Decision Records) — সম্পন্ন

### ADR-001 — Backend wholesale SMS provider

**সিদ্ধান্ত**: SMS-Man (প্রাইমারি — স্বাধীন সবচেয়ে ভালো reliability rating, সবচেয়ে বড় ক্যাটালগ), 5sim.net (সেকেন্ডারি/failover — সস্তা, ভালো API), GrizzlySMS (নিশ ফলব্যাক — শুধু Telegram/Discord-ক্লাস সার্ভিসে ভালো)। Hero-SMS স্পষ্টভাবে বাদ। **ফলাফল**: `ProviderAdapter` ইন্টারফেস কখনো একটা provider স্থায়ী ধরে লেখা যাবে না — দ্বিতীয় একটা টেস্টেড, প্রোডাকশন-রেডি adapter লঞ্চের আগে বাধ্যতামূলক।

### ADR-002 — একটামাত্র frontend app, role-based access

**প্রেক্ষাপট**: আগে client-dashboard, admin-dashboard, website — তিনটা আলাদা Next.js app হিসেবে স্ক্যাফোল্ড করা হয়েছিল (admin bundle পাবলিক থেকে আলাদা রাখা ভালো নিরাপত্তা-অভ্যাস, এবং প্রতিটা আলাদাভাবে deploy/scale করা যেত এই যুক্তিতে)। টিম এর বিপক্ষে সিদ্ধান্ত নিয়েছে: **একটাই ড্যাশবোর্ড, একটাই ফ্রন্টএন্ড প্রজেক্ট**।

**সিদ্ধান্ত**: `apps/frontend`-ই একমাত্র Next.js app। Next.js route group দিয়ে ভেতরে ভাগ করা:
```
apps/frontend/src/app/
├── (public)/    → /, /pricing, /login, /signup           — auth লাগে না
├── (client)/    → /dashboard, /wallet, /history,          — যেকোনো লগইন ইউজার
│                  /referrals, /profile
└── (admin)/     → /admin, /admin/services, /admin/users   — role === 'admin' শুধু
```
Access control একটাই জায়গায় enforced, `apps/frontend/src/proxy.ts`: (১) ব্যাকএন্ডের ইস্যু করা httpOnly `odosms_token` কুকি পড়ে, (২) `jose` দিয়ে edge-compatible ভেরিফাই করে (একই `JWT_SECRET`), (৩) `(client)`/`(admin)` রুটে ভ্যালিড সেশন না থাকলে `/login`-এ রিডাইরেক্ট, (৪) non-admin `/admin/*`-এ গেলে `/dashboard`-এ রিডাইরেক্ট। রুট-গ্রুপ ফোল্ডার নিজে থেকে কিছু enforce করে না — আসল সিকিউরিটি বাউন্ডারি middleware-এই।

**কেন তিনটা app-এর বদলে একটা**: একটা Next.js বিল্ড/deploy/Docker সার্ভিস (তিনটার বদলে) — ছোট টিমের ২-সপ্তাহ MVP টাইমলাইনে অপারেশনাল ওভারহেড অনেক কম। শেয়ার্ড UI প্রিমিটিভ এক জায়গায়, ভার্সন করার আলাদা প্যাকেজ লাগে না। টিম "একটাই ড্যাশবোর্ড" প্রোডাক্ট-সিদ্ধান্ত হিসেবে নিয়েছে, শুধু টেকনিক্যাল শর্টকাট না।

**যে ট্রেড-অফ মেনে নেওয়া হয়েছে**: admin কোড টেকনিক্যালি পাবলিক সাইটের একই JS বিল্ডে যায় (যদিও route-based code-splitting-এর কারণে admin-only চাংক পাবলিক bundle-এ থাকে না রিকোয়েস্ট-টাইমে)। ভবিষ্যতে hard security boundary সত্যিই দরকার হলে (যেমন কোনো compliance audit দাবি করলে) এই ADR রিভিজিট করে `(admin)`-কে আলাদা `apps/admin`-এ split করা যাবে — route-group স্ট্রাকচারের কারণে এই split মেকানিক্যাল হবে, পুরো রিরাইট না।

ব্রাঞ্চ ম্যাপিং এলাকা-ভিত্তিকই থাকে, app-ভিত্তিক না: `client-dashboard/<name>`, `admin-dashboard/<name>`, `website/<name>` — সবই `apps/frontend`-কে টার্গেট করে, শুধু ভিন্ন route-group সাবট্রি।

### ADR-003 — Provider abstraction হার্ড রিকোয়ারমেন্ট, ঐচ্ছিক উন্নতি না

**প্রেক্ষাপট**: ADR-001-এর সরাসরি ফলাফল — এই মার্কেটে ইতিমধ্যে দুইটা বড় backend provider কয়েক মাসের ব্যবধানে হারিয়ে গেছে।

**সিদ্ধান্ত**: `apps/backend/src/provider`-এ একটা একক `ProviderAdapter` ইন্টারফেস (`getNumber`, `getStatus`, `cancel`, `getPrices`) — প্রতিটা সরবরাহকারীর জন্য আলাদা ইমপ্লিমেন্টেশন (`SmsManAdapter`, `FiveSimAdapter`, `GrizzlySmsAdapter`)। একটা `ProviderRouterService` রানটাইমে নির্বাচন ও ফেইলওভার করে। এটা প্রাথমিক ব্যাকএন্ড বিল্ডেই শিপ হয়, পরে hardening pass হিসেবে না — একটা single-provider MVP যেটা "পরে" abstraction পায়, সেটাকে launch-blocking গ্যাপ হিসেবে গণ্য করা হয়, কারণ এই মার্কেটে ঢোকার পুরো premise-ই হলো আগের incumbent-দের এটা ছিল না।

**ফলাফল**: প্রতিটা নতুন provider ইন্টিগ্রেশন মানে existing ইন্টারফেসের পেছনে একটা নতুন adapter ক্লাস — rental/wallet বিজনেস লজিকে কখনো কোনো স্পেশাল কেস ঢোকানো হবে না।

## ২.৮ System Design — সম্পন্ন

Module boundaries: `AuthModule`, `RentalsModule`, `WalletModule`, `ServicesModule`, `AdminModule`, `ProviderModule`, `EventsModule`, `QueueModule`, `LegacyApiModule` — প্রতিটা NestJS-এ আলাদা মডিউল, স্পষ্ট dependency injection দিয়ে যুক্ত।

## ২.৯ Database Design ও ERD — আংশিক

স্কিমা সংজ্ঞা অংশ ২.১-এর "ডেটা মডেল" সেকশনে সম্পূর্ণ দেওয়া আছে। একটা visual ERD ডায়াগ্রাম এখনো তৈরি করা হয়নি — এখন পর্যন্ত শুধু স্কিমা টেক্সট আকারে বিদ্যমান।

## ২.১০ API Specification — আংশিক

REST API স্বয়ংক্রিয়ভাবে জেনারেট হওয়া ডকুমেন্টেশন (Swagger UI) আছে। Legacy sms-activate-compatible API-র প্রতিটা এন্ডপয়েন্ট অংশ ২.১-এ টেবিল আকারে দেওয়া আছে। Pagination/filtering/sorting এখনো কোনো লিস্ট-এন্ডপয়েন্টে দরকার হয়নি — ডেটার পরিমাণ কম থাকায়, ভবিষ্যতে দরকার হবে।

## ২.১১ Backend Architecture — সম্পন্ন

Controller → Service → Prisma — স্তর আলাদা রাখা হয়েছে প্রতিটা মডিউলে। Business logic controller-এ না রেখে service layer-এ — যাতে Legacy API ও REST API একই লজিক শেয়ার করে, কোনো ডুপ্লিকেট লজিক ছাড়াই।

## ২.১২ Authentication ও Authorization (সম্পূর্ণ) — সম্পন্ন

- পাসওয়ার্ড **argon2** দিয়ে হ্যাশ করা হয় — কখনো plaintext-এ সংরক্ষিত বা লগ হয় না।
- সেশন JWT (৭ দিনের মেয়াদ), ফ্রন্টএন্ডে একটা **httpOnly, sameSite: lax** কুকি হিসেবে পৌঁছায় — client-side JS-এ কখনো এক্সপোজ হয় না। `secure: true` স্বয়ংক্রিয়ভাবে চালু হয় production-এ।
- ফ্রন্টএন্ডের `proxy.ts` ও ব্যাকএন্ডের `JwtAuthGuard` — দুটোই স্বাধীনভাবে একই JWT verify করে, একই `JWT_SECRET`-এর বিপরীতে। ফ্রন্টএন্ড চেক শুধু UX-সুবিধা (পেজ রেন্ডার হওয়ার আগেই রিডাইরেক্ট), সিকিউরিটি বাউন্ডারি না। ব্যাকএন্ড প্রতিটা protected রিকোয়েস্টে পুনরায় চেক করে, যাই হোক না কেন।
- সাইনআপে এখনো ইমেইল ভেরিফিকেশন নাই — যেকোনো ইমেইল স্ট্রিং গ্রহণযোগ্য। বিজনেস মডেলের জন্য একাউন্ট-টেকওভার/স্প্যাম-সাইনআপ ঝুঁকি গুরুত্বপূর্ণ হলে production-এর আগে দরকার।
- দ্বি-স্তর প্রমাণীকরণ (2FA) নেই — MVP-তে প্রয়োজন নেই, admin একাউন্টে উচ্চতর মান দরকার হলে revisit করতে হবে।
- `/auth/login`-এ কোনো ব্রুট-ফোর্স-নির্দিষ্ট থ্রটলিং নেই — শুধু গ্লোবাল ১২০ req/min-per-IP লিমিটের সুবিধা পায়, যা টার্গেটেড পাসওয়ার্ড-গেসিং ধীর করার জন্য যথেষ্ট কড়া না। Production-এর আগে `/auth/login`-এ আলাদা কড়া সীমা যোগ করা দরকার।

## ২.১৩ Security (সম্পূর্ণ) — আংশিক

**Input Validation**: প্রতিটা NestJS এন্ডপয়েন্ট গ্লোবাল `ValidationPipe`-এর (`whitelist: true, forbidNonWhitelisted: true, transform: true`) মধ্য দিয়ে যায় — অজানা ফিল্ড সরাসরি প্রত্যাখ্যাত হয়। প্রতিটা DTO-তে স্পষ্ট `class-validator` কনস্ট্রেইন্ট আছে।

**Authorization**: `JwtAuthGuard` ও `RolesGuard`+`@Roles('admin')` সার্ভার-সাইডে (UI-তে না শুধু) প্রতিটা sensitive রুট গার্ড করে। `AdminOnly()` কম্পোজিট ডেকোরেটর প্রতিটা `/admin/*` কন্ট্রোলারে প্রয়োগ করা। Legacy sms-activate-compatible API একটা আলাদা `ApiKeyGuard` ব্যবহার করে — JWT সেশন সেখানে কখনো কাজ করবে না, আর API key কখনো JWT-গার্ডেড রুটে কাজ করবে না; দুটো প্রমাণীকরণ পদ্ধতি ডিজাইন অনুযায়ী একে অপরকে cross-authenticate করে না। Role কোনো সংরক্ষিত কলাম না — লগইন/সাইনআপের সময় `ADMIN_EMAILS` (কমা-বিভক্ত env var) থেকে derive হয় — ইচ্ছাকৃত MVP bootstrap, কিন্তু মানে admin promote/demote করতে env পরিবর্তন+পরবর্তী লগইন লাগবে, লাইভ অ্যাকশন না। সত্যিকারের admin-management UI দ্বিতীয় ধাপে।

**Rate Limiting ও Abuse Prevention**: গ্লোবাল `ThrottlerModule` (১২০ req/min/IP) প্রতিটা এন্ডপয়েন্টে (Legacy API-সহ)। প্রতি-একাউন্ট concurrent-rental সীমা (ডিফল্ট ২০) `RentalsService.create`-এ provider কল করার আগেই enforced। `/auth/login`, `/auth/signup`, `/wallet/transfer`-এ কোনো কড়া নির্দিষ্ট সীমা নেই — এগুলোই credential stuffing/স্প্যাম-একাউন্ট/ব্যালেন্স-ড্রেইনের সবচেয়ে মূল্যবান টার্গেট, production-এর আগে আলাদা কড়া throttling দরকার।

**CORS — ঠিক করা হয়েছে**: `main.ts` এখন `CORS_ORIGIN` env var (কমা-বিভক্ত তালিকা) থেকে allowlist বানায় এবং `credentials: true` সহ কল করে। Production-এ (`NODE_ENV=production`) `CORS_ORIGIN` সেট না থাকলে অ্যাপ বুট হতেই রিফিউজ করে — একটা মিসিং env var এখন নীরবে permissive fallback না করে জোরে ব্যর্থ হয়। লোকাল ডেভে সেট না থাকলে `http://localhost:3001`-এ ফলব্যাক করে। বাকি কাজ: deploy-এর সময় আসল production frontend ডোমেইন `CORS_ORIGIN`-এ বসানো।

**Secure HTTP Headers**: `helmet()` গ্লোবালি প্রয়োগ করা — স্ট্যান্ডার্ড বেসলাইন সেট করে, MVP স্কেলে কোনো কাস্টম ওভাররাইড দরকার নেই।

**Injection Protection**: সব ডেটাবেজ অ্যাক্সেস Prisma-র মাধ্যমে — কোনো raw SQL string concatenation নেই, তাই ক্লাসিক SQL injection স্ট্রাকচারালি সম্ভব না। ভবিষ্যতে `$queryRaw` লাগলে সবসময় parameterized placeholder ব্যবহার করতে হবে, string interpolation কখনো না।

**File Upload Security**: এখনো প্রযোজ্য না — কোনো file upload ফিচার MVP-তে নেই। যোগ হলে (যেমন KYC ডকুমেন্ট) এই সেকশন আপডেট করতে হবে: allowed MIME type, max size, storage location/ACL, public-serving সিদ্ধান্ত।

**Password Security**: argon2 hashing, ন্যূনতম ৮ ক্যারেক্টার class-validator দিয়ে enforced। কোনো maximum-length cap নেই এখনো — অত্যন্ত দীর্ঘ পাসওয়ার্ড দিয়ে trivial DoS এড়াতে একটা cap (যেমন ১২৮ ক্যারেক্টার) যোগ করা উচিত।

**Secret Management**: `.env` gitignored, `.env.example`-এ শুধু placeholder। `docker-compose.yml`-এ ডেভেলপমেন্ট ডিফল্ট (`dev-secret-change-me`, `odosms_dev_password`) ইনলাইন আছে — লোকাল ডেভের জন্য ঠিক আছে, কিন্তু **এই ডিফল্টগুলো কখনো production-এ পৌঁছাবে না** — JWT_SECRET, DATABASE_URL credentials, পেমেন্ট গেটওয়ে key, provider API key — সবকিছু রিয়েল, রোটেটেড secret দিয়ে প্রতিস্থাপন করতে হবে, secret manager দিয়ে ইনজেক্ট করে, কোথাও কমিট না করে। Legacy API-র API key sha256-hashed সংরক্ষিত — raw key একবারই দেখানো হয়, ডেটাবেজ থেকে পুনরুদ্ধারযোগ্য না।

**Webhook Security**: NOWPayments deposit webhook রও রিকোয়েস্ট বডির উপর HMAC-SHA512 স্বাক্ষর যাচাই করে (raw body ব্যবহার করে, re-serialized parsed body না) — IPN secret ছাড়া কেউ ভুয়া "payment finished" callback জাল করতে পারবে না।

**Sensitive Data Exposure**: API রেসপন্স হাতে-গঠিত DTO — passwordHash/apiKeyHash কখনো ভুলবশত ক্লায়েন্টে সিরিয়ালাইজড হয় না। ট্রানজেকশনের পুরো `meta` JSON (যেখানে ইমেইল থাকতে পারে ট্রান্সফারে) মালিক ইউজারকে যেমন-তেমন ফেরত যায় — গ্রহণযোগ্য যেহেতু এটা নিজের ডেটা।

**Production-এর আগে অ্যাকশন আইটেম**: (১) ~~CORS আসল frontend origin-এ সীমাবদ্ধ করা~~ — কোডে সম্পন্ন, শুধু deploy-এর সময় আসল ডোমেইন `CORS_ORIGIN`-এ বসাতে হবে। (২) প্রতিটা dev-default secret রিয়েল, রোটেটেড ভ্যালু দিয়ে প্রতিস্থাপন। (৩) `/auth/login`, `/auth/signup`, `/wallet/transfer`-এ ডেডিকেটেড rate limit যোগ। (৪) সাইনআপে ইমেইল ভেরিফিকেশন (বিজনেস প্রয়োজন হলে)। (৫) সর্বোচ্চ পাসওয়ার্ড দৈর্ঘ্য cap।

## ২.১৪ Frontend Architecture — সম্পন্ন

একটামাত্র Next.js app, route group দিয়ে বিভক্ত (`(public)`, `(client)`, `(admin)`)। ফ্রন্টএন্ড নিজেই একটা পাতলা BFF — Next.js নিজেই `/api/*` route handler দিয়ে NestJS backend-কে প্রক্সি করে, httpOnly cookie কখনো client JS-এ এক্সপোজ হয় না।

## ২.১৫ Website — সম্পন্ন (বিস্তারিত ২.৬-এ)

## ২.১৬ Client Dashboard — সম্পন্ন (বিস্তারিত ২.৬-এ)

## ২.১৭ Admin Dashboard — সম্পন্ন (বিস্তারিত ২.৬-এ)

## ২.১৮ Integration Specification — আংশিক

| Integration | স্ট্যাটাস |
|---|---|
| NOWPayments (crypto deposit) | ইমপ্লিমেন্টেড, HMAC webhook verify সহ — exact field-shape লাইভ অ্যাকাউন্ট দিয়ে ভেরিফাই বাকি |
| SMS-Man (primary provider) | Adapter লেখা — exact endpoint shape ভেরিফাই বাকি (docs bot-protection দিয়ে ব্লকড ছিল) |
| 5sim / GrizzlySMS | দ্বিতীয় ধাপ — adapter এখনো লেখা হয়নি, architecture-এ জায়গা রাখা আছে |
| Firebase Cloud Messaging | দ্বিতীয় ধাপ (mobile push) — mobile-bff-তে কোড আছে কিন্তু backend push-devices endpoint নাই |

**Failure handling**: প্রতিটা external call try/catch + graceful error code-এ মোড়ানো — কোনো raw exception ইউজারের কাছে যায় না।

## ২.১৯ Notification, File, Queue — আংশিক

**Queue**: BullMQ (rental polling, delayed retry) + RabbitMQ (domain events) — দুটোই কাজ করছে, ভেরিফাইড।
**Notification**: শুধু RabbitMQ ইভেন্ট পাবলিশ হয় (`sms.received`) — mobile push consumer কোড আছে কিন্তু backend push-device রেজিস্ট্রেশন এন্ডপয়েন্ট নাই, তাই আসল push এখনো কাজ করবে না। Email notification নেই।
**File Management**: কোনো ফিচার নেই এখনো — MVP-তে দরকার হয়নি।

## ২.২০ Testing Strategy (সম্পূর্ণ) — আংশিক

**বর্তমান অবস্থা**: স্বয়ংক্রিয় টেস্ট কভারেজ **০%**। NestJS স্ক্যাফোল্ডের ডিফল্ট `app.controller.spec.ts` মুছে ফেলা হয়েছিল (placeholder এন্ডপয়েন্ট আর নেই বলে) এবং Auth/Rentals/Wallet/Provider/Admin মডিউলের জন্য কোনো প্রতিস্থাপন টেস্ট লেখা হয়নি। এখন পর্যন্ত সবকিছু (সাইনআপ→লগইন→রেন্ট→পোল→চার্জ ফ্লো, Legacy API, RBAC রিডাইরেক্ট) **ম্যানুয়ালি curl দিয়ে** যাচাই করা হয়েছে QA পাসের সময়। সেই ম্যানুয়াল পাস মূল্যবান ছিল কিন্তু পুনরাবৃত্তিযোগ্য বা regression-প্রুফ না।

**Test ধরন**: Unit tests (Jest — সার্ভিস-স্তরের লজিক আইসোলেশনে, Prisma/provider/gateway মক করে), Integration/API tests (Jest+Supertest — পুরো HTTP request→module→টেস্ট-ডেটাবেজ round trip), Frontend component tests (এখনো সেটআপ করা হয়নি), End-to-end tests (এখনো সেটআপ করা হয়নি, Playwright natural fit)। MVP স্কেলে ব্যাকএন্ডের unit+integration টেস্টই অগ্রাধিকার — কারণ টাকার লজিক সেখানেই থাকে।

**অগ্রাধিকার ক্রম (সবচেয়ে বেশি ঝুঁকিপূর্ণ প্রথমে)**:
১. `WalletService` — balance arithmetic, transfer atomicity, deposit webhook idempotency (একই IPN কল আবার এলে ব্যালেন্স দুইবার ক্রেডিট হওয়া চলবে না)।
২. `RentalsService` + `RentalPollingProcessor` — "কোড না পেলে চার্জ নেই" পুরো বিজনেস মডেলের বিশ্বাসের ভিত্তি; এখানে বাগ মানে রাজস্ব হারানো (কোড পেয়েও চার্জ না করা) অথবা মূল প্রতিশ্রুতি ভাঙা (ডেলিভারি ছাড়া চার্জ করা)।
৩. `AuthService` — পাসওয়ার্ড হ্যাশিং/ভেরিফিকেশন, JWT ইস্যু, `ADMIN_EMAILS` role-bootstrap লজিক, API key হ্যাশিং/লুকআপ।
৪. `AdminUsersService` / `AdminServicesService` — balance adjustment ও pricing পরিবর্তন admin-trusted কিন্তু তবুও সঠিকতা-টেস্ট দরকার।
৫. `ApiKeyGuard` / `JwtAuthGuard` / `RolesGuard` — auth বাগ মানে হয় বৈধ ইউজার লক-আউট, নাহলে আরও খারাপ, অননুমোদিত অ্যাক্সেস।

**"ভালো কভারেজ" মানে কী — happy path-এর বাইরে**: প্রতিটা মডিউলে টেস্ট করতে হবে — সাফল্যের পথ, অপর্যাপ্ত ব্যালেন্স/অজানা সার্ভিস/max-price অতিক্রম (প্রতিটার নিজস্ব error code আছে), concurrency limit অতিক্রম, banned user, self-transfer ও transfers-disabled, invalid/expired session, invalid API key, webhook replay/bad signature (idempotency গ্যারান্টি), provider failure।

**Test environment**: Integration test-এর জন্য একটা রিয়েল (টেস্ট) PostgreSQL ইনস্ট্যান্স দরকার, mock না — Prisma-র আচরণ (unique constraint, cascading relation, transaction semantics) নিজেই যাচাইয়ের অংশ। আলাদা `odosms_test` ডেটাবেজ ব্যবহার করা, dev ডেটাবেজ কখনো না।

**CI integration**: প্রতিটা PR-এ টেস্ট স্যুট চলবে ও `dev`-এ merge-এর আগে পাস করতে হবে। বাস্তব কভারেজ না আসা পর্যন্তও CI-এর টেস্ট স্টেজ চালু রাখা উচিত ("0 tests" রিপোর্ট করে হলেও), যাতে গ্যাপটা প্রতিটা PR-এ দৃশ্যমান থাকে, ভুলে না যায়।

**Production-এর আগে অ্যাকশন আইটেম**: (১) উপরের পাঁচটা মডিউলের ইউনিট টেস্ট লেখা — টাকা unattended চলার আগে সবচেয়ে বেশি-লিভারেজ কাজ। (২) CI test stage দাঁড় করানো। (৩) অন্তত একটা end-to-end smoke test (সাইনআপ→রেন্ট→ওয়ালেট)।

## ২.২১ QA ও Bug Management — আংশিক

QA পাস চলাকালীন একাধিক প্রকৃত বাগ পাওয়া গিয়েছিল: নির্ভরতা-সংস্করণ সংঘর্ষ (npm ERESOLVE), ডেটাবেজ-স্কিমা সিনট্যাক্স ত্রুটি (Prisma-তে `/** */` কমেন্ট অবৈধ), টাইপ-সংক্রান্ত কম্পাইল ত্রুটি (`import type` প্রয়োজন), Alpine-এ OpenSSL অনুপস্থিতি (Prisma রানটাইম ক্র্যাশ), amqplib টাইপ মিসম্যাচ, Redis পোর্ট সংঘর্ষ (অন্য প্রজেক্টের সাথে), RabbitMQ রেস-কন্ডিশন (mobile-bff বুট-টাইমে)। প্রতিটা চিহ্নিত করে ঠিক করে যথাযথ ব্রাঞ্চে কমিট করা হয়েছে। কোনো প্রথাগত bug-tracking প্রক্রিয়া (তীব্রতা/অগ্রাধিকার ফরম্যাট) এখনো প্রতিষ্ঠিত হয়নি।

## ২.২২ Code Review ও Git Workflow (সম্পূর্ণ) — সম্পন্ন

### Repository shape

একটা মনোরেপো, একটা `docker compose up`। ডেটাবেজ, মেসেজ ব্রোকার, ক্যাশ, প্রতিটা app — সব এই একটা রিপোতে থাকে এবং একসাথে চালু হয়।

```
odosms/
├── docker-compose.yml
├── .env.example
├── package.json          (npm workspaces root)
├── docs/
└── apps/
    ├── backend/    NestJS core API
    ├── frontend/   Next.js — ONE app: public+client+admin, role-based route access
    ├── mobile-bff/ Express.js
    └── mobile/     (দ্বিতীয় ধাপ) React Native app
```

### শাখা কাঠামো

স্থায়ী শাখা: `main` (শুধু `dev` থেকে merge, শুধু রিলিজের সময়, সরাসরি কমিট নিষেধ), `dev` (integration, সব ফিচার ব্রাঞ্চ এখানে merge হয়, সরাসরি কমিট নিষেধ)।

**ফিচার ব্রাঞ্চ নামকরণ**: প্যাটার্ন `<area>/<developer-name>`। এলাকা-ভিত্তিক নামকরণ (কোন app-এ থাকে তার ভিত্তিতে না) — `frontend` একটাই app, কিন্তু তার ভেতরের তিনটা এলাকা (public site, client dashboard, admin dashboard) নিজস্ব ব্রাঞ্চ namespace পায় যাতে দুইজন মানুষ `apps/frontend`-এর ভিন্ন অংশে একসাথে কাজ করতে পারে সংঘর্ষ ছাড়াই।

| এলাকা | ব্রাঞ্চ প্রিফিক্স | ফোল্ডার |
|---|---|---|
| Backend (NestJS API) | `backend/<name>` | `apps/backend` |
| Frontend — client dashboard | `client-dashboard/<name>` | `apps/frontend/src/app/(client)/**` |
| Frontend — admin dashboard | `admin-dashboard/<name>` | `apps/frontend/src/app/(admin)/**` |
| Frontend — public website | `website/<name>` | `apps/frontend/src/app/(public)/**` |
| Mobile BFF | `mobile-bff/<name>` | `apps/mobile-bff` |
| Mobile App (দ্বিতীয় ধাপ) | `mobile/<name>` | `apps/mobile` |
| Infra/Docker/CI/docs | `infra/<name>` | root-level files, `docs/` |

উদাহরণ: `backend/mahbub`, `client-dashboard/mahbub`, `admin-dashboard/mahbub`, `website/mahbub`।

**কেন একটা frontend app-এর সাথেও এটা কাজ করে**: `apps/frontend/src/app` তিনটা Next.js route group-এ ভাগ করা (`(public)`, `(client)`, `(admin)`) যা উপরের তিনটা ব্রাঞ্চ প্রিফিক্সের সাথে ১:১ ম্যাপ করে। `admin-dashboard/mahbub` নামের ব্রাঞ্চ শুধু `(admin)/`-এর নিচের ফাইল স্পর্শ করে, তাই ভিন্ন এলাকায় কাজ করা মানুষের মধ্যে merge conflict কম হয় যদিও সবকিছু একই app ও একই `dev` ব্রাঞ্চে যায়।

**টিম বড় হলে**: `<area>/<name>` কনফ্লিক্ট করবে যখন একজনের একই এলাকায় দুইটা কাজ একসাথে চলবে। তখন `<area>/<name>-<short-task>` (যেমন `backend/mahbub-wallet-ledger`) প্যাটার্নে স্যুইচ করা — পুরনো ব্রাঞ্চ রিনেম করার দরকার নেই, শুধু নতুনগুলো এই কনভেনশনে।

**নিয়ম**: (১) `main` বা `dev`-এ কখনো সরাসরি commit না। (২) সবসময় সর্বশেষ `dev` থেকে ব্রাঞ্চ করা। (৩) ফিচার ব্রাঞ্চে নিয়মিত commit/push। (৪) PR সবসময় `dev`-কে টার্গেট করে, `main`-কে না। (৫) `dev`-এ squash-merge প্রেফার করা, যাতে history পরিষ্কার থাকে। (৬) `dev` থেকেই staging deploy হয়। (৭) `main` শুধু একটা deliberate `dev`→`main` release PR দিয়ে এগোয়, ট্যাগসহ (যেমন `v0.1.0-mvp`)। (৮) Production hotfix: `main` থেকে `hotfix/<name>` ব্রাঞ্চ করে ফিক্স করে **main এবং dev উভয়েতেই** সাথে সাথে merge back করা।

### Commit message convention

Conventional Commits ব্যবহার করা: `feat(admin-dashboard): add services CRUD table`, `fix(backend): correct balance rounding`, `chore(infra): add docker-compose healthchecks`। এটা পরে changelog জেনারেট করা সহজ করে এবং `git log`-কে এলাকা-ভিত্তিক স্ক্যানযোগ্য রাখে।

### Docker-first local development

পুরো স্ট্যাক রুট থেকে `docker compose up -d` দিয়ে ওঠে। প্রতিটা app-এর নিজস্ব `Dockerfile.dev` আছে যা live source মাউন্ট করে hot reload-এর জন্য — কারো লোকালে Postgres/RabbitMQ/Redis/Node ইনস্টল করার দরকার নেই, শুধু Docker।

| Service | Port |
|---|---|
| backend (NestJS) | 3000 |
| frontend | 3001 |
| mobile-bff | 4001 |
| PostgreSQL | 5432 |
| RabbitMQ (AMQP) | 5672 |
| RabbitMQ management UI | 15672 |
| Redis | 6380 (host-সাইড রিম্যাপড, অন্য প্রজেক্টের সাথে কনফ্লিক্ট এড়াতে) |

কোড রিভিউ প্রক্রিয়া (একাধিক ব্যক্তির টিমে যেটা প্রযোজ্য — PR template, reviewer checklist) এখনো ডকুমেন্টেড না — এখন পর্যন্ত single-developer flow।

## ২.২৩ CI/CD & Deployment Specification (সম্পূর্ণ) — বাকি, শুধু স্পেক আছে

**বর্তমান অবস্থা**: কোনো CI/CD পাইপলাইন নেই। প্রতিটা বিল্ড, টেস্ট রান, ডিপ্লয় এখন পর্যন্ত ম্যানুয়াল (লোকাল মেশিনে `docker compose build/up`, `prisma migrate dev`)। কোনো staging বা production পরিবেশ এখনো নেই — শুধু লোকাল Docker development।

**Environments**:

| Environment | উদ্দেশ্য | কোন ব্রাঞ্চ থেকে | স্ট্যাটাস |
|---|---|---|---|
| Local dev | প্রতিদিনের ডেভেলপমেন্ট | `docker-compose.yml` | বিদ্যমান, কাজ করছে (end-to-end ভেরিফাইড) |
| Staging | Pre-production verification, UAT | `dev` | Provision করা হয়নি |
| Production | রিয়েল ইউজার, রিয়েল টাকা | `main` | Provision করা হয়নি |

Staging/production অবকাঠামো provision করাটা নিচের পাইপলাইনের একটা পূর্বশর্ত, শুধু CI/CD কনফিগ দিয়ে সমাধান হবে না।

**Pipeline stages (টার্গেট)**:

*প্রতিটা pull request-এ (dev বা main-এর দিকে)*: dependency install → Lint → Type-check (`tsc --noEmit` — QA পাসে পাওয়া ঠিক এই ধরনের বাগ ধরে) → automated test (এখনো না থাকলেও "0 tests" রিপোর্ট করে চালানো, silently skip না) → প্রতিটা Docker image বিল্ড (dependency-version mismatch, Prisma schema error ধরার জন্য)। **উপরের কোনোটা fail করলে PR `dev`-এ mergeable হবে না।**

*`dev`-এ merge হলে*: বিল্ড স্টেপ আবার, তারপর staging-এ deploy। `prisma migrate deploy` (migrate dev না — deploy হলো non-interactive, production-safe ভ্যারিয়েন্ট) staging ডেটাবেজে চালানো। Staging-এর বিরুদ্ধে বেসিক smoke test।

*`main`-এ merge হলে (release)*: `GIT_WORKFLOW.md` অনুযায়ী, শুধু একটা deliberate `dev`→`main` release PR দিয়ে, ট্যাগসহ। Production image বিল্ড, ভার্সন-ট্যাগড (শুধু `latest` না)। Migration চালানোর আগে একটা pre-deploy ডেটাবেজ ব্যাকআপ — অ-আলোচনাযোগ্য। `prisma migrate deploy` production-এ। নতুন image deploy। Production smoke test।

**সাজেস্টেড টুলিং**: GitHub Actions — repo ইতিমধ্যে GitHub-স্টাইল ব্রাঞ্চিং-এ আছে বলে স্বাভাবিক ফিট। একটা `.github/workflows/ci.yml` PR চেকের জন্য, একটা `.github/workflows/deploy.yml` deploy স্টেজের জন্য। এই কোডবেসের জন্য কোনো ভারী CI সিস্টেম দরকার নেই — সেটা আনা মানে ADR-002-এ যে ধরনের অপ্রয়োজনীয় জটিলতা এড়ানো হয়েছিল সেই একই ভুল করা।

**Rollback strategy**: *Application rollback* — আগের image ট্যাগ পুনরায় deploy করা (প্রতিটা release ভার্সন-ট্যাগড বলে rebuild ছাড়াই একটা কমান্ড)। *Migration rollback* — Prisma migration ডিফল্টে forward-only; একটা migration চালানোর আগে ভাবতে হবে সেটা বর্তমানে deploy করা অ্যাপ ভার্সনের সাথে backward-compatible কিনা deploy-এর সময়কালে। ধ্বংসাত্মক migration (কলাম/টেবিল ড্রপ) দুই ধাপে দুই আলাদা release-এ করা — একটাতে কোড থেকে ব্যবহার বন্ধ, পরেরটায় ড্রপ, কখনো একই release-এ দুটোই না। *Full incident rollback* — ডেটা করাপশন হলে সেটা BACKUP_DISASTER_RECOVERY ইভেন্ট, সাধারণ redeploy না।

**Production-এর আগে অ্যাকশন আইটেম**: (১) staging ও production হোস্ট/অবকাঠামো provision। (২) উপরের GitHub Actions workflow লেখা। (৩) নিশ্চিত করা CI/CD আসলে `prisma migrate deploy` চালায়, `migrate dev` না (যেটা interactive prompt করতে পারে, automation-এর জন্য নিরাপদ না)।

## ২.২৪ Staging পরিবেশ — বাকি

কোনো মধ্যবর্তী (staging) সার্ভার এখনো প্রস্তুত করা হয়নি। বর্তমানে শুধু স্থানীয় ডেভেলপমেন্ট পরিবেশ এবং (ভবিষ্যতের) প্রকৃত পরিবেশ আছে — মাঝখানের ধাপটা এখনো ফাঁকা।

## ২.২৫ UAT (User Acceptance Testing) — হয়নি

ব্যবসা-মালিক পর্যায়ে কোনো প্রথাগত গ্রহণযোগ্যতা-পরীক্ষার চক্র এখনো সম্পন্ন হয়নি। হাতে-কলমে করা QA-ই এখন পর্যন্ত একমাত্র যাচাইকরণ পদ্ধতি।

## ২.২৬ Production Release Checklist (সম্পূর্ণ) — বাকি (এখনকার প্রধান কাজ)

প্রথম (ও প্রতিটা) production deployment-এর আগে এই ক্রম অনুসরণ করতে হবে। **[BLOCKING]** চিহ্নিত আইটেম বাদ দেওয়া যাবে না।

**১. Requirement ও scope sign-off**: ২-সপ্তাহ MVP স্কোপ যা শিপ হয়েছে সেটা প্ল্যানের সাথে মেলে কিনা যাচাই। যা কিছু descope/defer করা হয়েছে সেটা যথাযথ প্ল্যান ডকুমেন্টে দ্বিতীয়-ধাপ হিসেবে রেকর্ড করা, চুপচাপ হারিয়ে না ফেলা।

**২. Security [BLOCKING]**: CORS ইতিমধ্যে কোডে ফিক্সড (`CORS_ORIGIN` env var, production-এ না থাকলে বুট রিফিউজ) — শুধু deploy-এর সময় আসল ডোমেইন বসাতে হবে। `JWT_SECRET` রিয়েল, র‍্যান্ডম, রোটেটেড ভ্যালু — backend ও frontend-এ অভিন্ন কিন্তু কখনো dev-default না। `DATABASE_URL`, পেমেন্ট গেটওয়ে key, provider API key, `ADMIN_EMAILS` — সব রিয়েল production ভ্যালুতে, secret manager থেকে সোর্স করা।

**৩. Database [BLOCKING]**: Production PostgreSQL provisioned, শুধু অ্যাপ্লিকেশনের নেটওয়ার্ক থেকে reachable (publicly exposed না)। `prisma migrate deploy` চালানো (migrate dev না)। Migration চালানোর ঠিক আগে একটা ব্যাকআপ নেওয়া। Automated daily backup pipeline লাইভ, রিয়েল ইউজার ডেটা জমা হওয়ার আগে।

**৪. Infrastructure ও domain**: Domain+DNS production হোস্টে পয়েন্ট করা। SSL/TLS সনদ ইস্যু ও auto-renewing। Reverse proxy সঠিকভাবে `/` ও API path রাউট করছে। Firewall শুধু প্রয়োজনীয় পোর্ট খোলা রাখছে (DB/Redis/RabbitMQ পাবলিকলি reachable না)।

**৫. Application connectivity smoke checks**: Frontend backend-কে পৌঁছাতে পারছে (server-side ও browser-side দুই ভ্যারিয়েবলই সঠিকভাবে resolve করছে)। Backend PostgreSQL/Redis/RabbitMQ-কে পৌঁছাতে পারছে। `/health` ও frontend homepage পাবলিক ডোমেইন থেকে 200 রিটার্ন করছে।

**৬. মূল ব্যবসায়িক প্রবাহ — ম্যানুয়াল স্মোক টেস্ট [BLOCKING]**: Sign up→session cookie→`/dashboard`। Log in। Non-admin `/admin`-এ গেলে `/dashboard`-এ redirect (RBAC এখনো enforced)। একটা সার্ভিসের জন্য নম্বর রেন্ট→`RECEIVED` স্ট্যাটাসে কোডসহ→ঠিক সার্ভিসের দামে ব্যালেন্স debit। Wallet: deposit শুরু (payment address রিটার্ন হচ্ছে কিনা)। Admin: `/admin` overview, `/admin/users`, `/admin/services` শুধু admin-এর জন্যই reachable। Legacy API: fresh API key দিয়ে getBalance ও getNumber।

**৭. Payments**: IPN URL রিয়েল পাবলিক webhook URL-এ পয়েন্ট করছে (localhost না)। একটা রিয়েল (ছোট-মূল্যের) end-to-end ক্রিপ্টো ডিপোজিট টেস্ট করা হয়েছে launch ঘোষণার আগে, শুধু API-লেভেল স্মোক টেস্ট না।

**৮. Monitoring ও alerting**: Application log কোথাও durable জায়গায় সংগ্রহ হচ্ছে (শুধু `docker compose logs` না, যেটা container recreation-এ হারিয়ে যায়)। Public domain ও `/health`-এ বেসিক uptime monitoring। Launch-পরবর্তী প্রথম ২৪-৪৮ ঘণ্টা কেউ আসলে log/alert দেখছে।

**৯. Rollback readiness**: আগের release-এর Docker image ট্যাগ redeploy করার জন্য এখনো উপলব্ধ। Pre-migration ব্যাকআপ কনফার্মড restorable (শুধু "নেওয়া হয়েছে" না)।

**১০. Post-deploy**: DNS/SSL পুরো লাইভ হওয়ার পর লাইভ public domain-এর বিরুদ্ধে §৬-এর স্মোক টেস্ট আবার চালানো। §৬ ও §৭ দুটোই ক্লিনভাবে pass করার পরই launch ঘোষণা।

## ২.২৭ Monitoring ও Logging — বাকি

এই মুহূর্তে শুধু সাধারণ কন্টেইনার-লগ দেখা যায় — কোনো স্থায়ী লগ-সংরক্ষণ, uptime-পর্যবেক্ষণ, বা সতর্কতা-ব্যবস্থা এখনো নেই।

## ২.২৮ Backup ও Disaster Recovery Plan (সম্পূর্ণ) — পরিকল্পনা আছে, বাস্তবায়ন নেই

**বর্তমান অবস্থা**: লোকাল Docker development-এ PostgreSQL ডেটা একটা একক Docker volume-এ থাকে একটা মেশিনে, **কোনো ব্যাকআপ প্রক্রিয়া ছাড়াই**। সেই volume হারালে প্রতিটা ইউজার, ব্যালেন্স, রেন্টাল রেকর্ড হারিয়ে যাবে। এটা লোকাল ডেভেলপমেন্টের জন্য গ্রহণযোগ্য, production-এর জন্য না।

**কী ব্যাকআপ দরকার, কী দরকার নেই**:

| Store | কী থাকে | অগ্রাধিকার |
|---|---|---|
| PostgreSQL | ইউজার, ব্যালেন্স, রেন্টাল, ট্রানজেকশন, সার্ভিস, provider একাউন্ট, admin audit log | সবচেয়ে জরুরি — সিস্টেমের একমাত্র সত্যের উৎস, আর্থিক ডেটা শুধু এখানেই থাকে |
| Redis | BullMQ job queue (rental-polling) | কম — Redis হারালে active rental পোলিং বন্ধ হয়ে expire হয়ে যায়, টাকা হারায় না (রেন্টাল শুধু confirmed receipt-এ চার্জ করে) — বিরক্তিকর, catastrophic না |
| RabbitMQ | `sms.received` ইভেন্ট | কম — miss হওয়া ইভেন্ট মানে miss হওয়া push notification, miss হওয়া চার্জ বা ডেটা-লস না |
| Application code/images | — | Git+container registry কভার করে |

**সিদ্ধান্ত**: PostgreSQL-ই একমাত্র store যেটার জন্য সত্যিকারের ব্যাকআপ স্ট্র্যাটেজি দরকার।

**ব্যাকআপ শিডিউল ও retention (production-এর টার্গেট)**: Frequency — automated daily `pg_dump`, কম-ট্রাফিক সময়ে। Retention — ৩০টা দৈনিক + ১২টা মাসিক ব্যাকআপ, তারপর age out। Storage — off-host object storage-এ (S3-compatible) প্রতিটা dump-এর পরপরই আপলোড, একই সার্ভারে রাখা ব্যাকআপ সেই সার্ভারের ব্যর্থতা থেকে বাঁচায় না। Encryption — at rest এনক্রিপ্টেড, ইউজার ইমেইল/ব্যালেন্স/ট্রানজেকশন হিস্ট্রি থাকে বলে।

**পুনরুদ্ধার প্রক্রিয়া**: (১) matching PostgreSQL 16 ইনস্ট্যান্স provision। (২) object storage থেকে টার্গেট ব্যাকআপ ফাইল আনা। (৩) একটা freshly তৈরি ডেটাবেজে restore — কখনো live ডেটাবেজের উপর overwrite না, নিশ্চিত না হয়ে যে এটা deliberate DR ইভেন্ট। (৪) `prisma migrate deploy` চালিয়ে নিশ্চিত করা restored schema বর্তমান migration history-র সাথে মেলে। (৫) `DATABASE_URL` restored instance-এ পয়েন্ট করে backend redeploy, smoke test চালানো।

**পুনরুদ্ধার-পরীক্ষা (যেটা বেশিরভাগ টিম বাদ দেয়)**: কখনো restore না করা ব্যাকআপ একটা আশা মাত্র, পরিকল্পনা না। **মাসিক restore drill** শিডিউল করা — সর্বশেষ ব্যাকআপ টেনে একটা throwaway staging ডেটাবেজে restore করে যাচাই করা: restore ত্রুটি ছাড়া সম্পন্ন হয়, row count স্বাভাবিক, একটা টেস্ট লগইন সফল হয়। প্রতিটা drill-এর ফলাফল লগ করা।

**Recovery objectives**: RPO (সর্বোচ্চ গ্রহণযোগ্য ডেটা-লস) — ২৪ ঘণ্টা (একটা দৈনিক ব্যাকআপ সাইকেল)। RTO (সর্বোচ্চ গ্রহণযোগ্য ডাউনটাইম) — কয়েক ঘণ্টা, মূলত নতুন Postgres ইনস্ট্যান্স কত দ্রুত provision করা যায় তার উপর নির্ভর করে।

**Disaster scenarios**: ডেটাবেজ করাপশন/ভুল ডিলিট → সাম্প্রতিকতম pre-incident ব্যাকআপ থেকে restore। হোস্ট/সার্ভার সম্পূর্ণ ক্ষতি → নতুন অবকাঠামো provision, off-host ব্যাকআপ থেকে restore। Deploy-টাইম migration ব্যর্থতা → CI/CD rollback strategy দিয়ে কভার্ড (application-level rollback, full DR ইভেন্ট না)।

**Production-এর আগে অ্যাকশন আইটেম**: (১) automated daily `pg_dump`→object storage পাইপলাইন দাঁড় করানো। (২) প্রথম মাসিক restore drill production ডেটাবেজ লাইভ হওয়ার একই সপ্তাহে ক্যালেন্ডারে রাখা, "পরে কখনো" না।

## ২.২৯ Documentation — সম্পন্ন

এই ফাইলটাই তার প্রমাণ — নীতি হলো Documentation-ই সত্যের উৎস, code তার implementation মাত্র। এই প্রজেক্টে ডকুমেন্টেশনের কিছু অংশ কোডের পরে এসেছে (implementation আগে হয়ে গিয়েছিল) — এই মাস্টার ডকুমেন্ট সেই ফাঁক পূরণ করে। ভবিষ্যতে নতুন যেকোনো ফিচারের ক্ষেত্রে ডকুমেন্টেশন-প্রথম নীতি অনুসরণ করা উচিত।

## ২.৩০ Maintenance ও Change Management — প্রক্রিয়া এখনো সক্রিয় হয়নি

যেহেতু এখনো প্রকৃত পরিবেশে স্থাপন হয়নি, এই প্রক্রিয়া এখনো কার্যকর না। নীতি আগে থেকেই ঠিক করা আছে: কোনো নতুন ফিচার বা ব্যবসায়িক-নিয়ম পরিবর্তনের প্রয়োজন হলে প্রথমে requirement ডকুমেন্ট হালনাগাদ করা হবে, তার প্রভাব বিশ্লেষণ করা হবে, তারপরই development শুরু হবে — কোনো ডেভেলপার নিজের সিদ্ধান্তে অনুমোদিত ব্যবসায়িক-লজিক পরিবর্তন করবে না।

---

# সারসংক্ষেপ

**যা শক্তভাবে দাঁড়িয়ে আছে**: Requirement analysis, business logic, project scope, স্থাপত্য, ব্যাকএন্ড, ফ্রন্টএন্ড, ওয়েবসাইট, ক্লায়েন্ট ও অ্যাডমিন ড্যাশবোর্ড — সবকিছু তৈরি এবং হাতে-কলমে সম্পূর্ণভাবে যাচাইকৃত (সাইনআপ→লগইন→রেন্ট→পোল→কোড রিসিভ→ব্যালেন্স কর্তন, Legacy API, RBAC redirect — সব সফলভাবে কাজ করেছে বাস্তব Docker পরিবেশে)।

**প্রকৃত পরিবেশে যাওয়ার আগে চারটা প্রধান বাধা বন্ধ করতে হবে**:

প্রথমত (সমাধান হয়ে গেছে), CORS এখন কোডে সীমাবদ্ধ — শুধু deploy-এর সময় `CORS_ORIGIN`-এ আসল প্রোডাকশন ডোমেইন বসানো বাকি। দ্বিতীয়ত, প্রকৃত হোস্টিং, ডোমেইন এবং নিরাপত্তা-সনদ এখনো প্রস্তুত করা হয়নি। তৃতীয়ত, ডেভেলপমেন্টের ডিফল্ট গোপন-কী/পাসওয়ার্ডগুলো বাস্তব, নতুন করে তৈরি করা প্রতিস্থাপন দরকার। চতুর্থত, অন্তত সবচেয়ে ঝুঁকিপূর্ণ অংশগুলোর (ওয়ালেট, রেন্টাল) জন্য কিছু স্বয়ংক্রিয় পরীক্ষা লেখা দরকার, কারণ শূন্য-শতাংশ পরীক্ষা-কভারেজ নিয়ে আর্থিক লেনদেন সংশ্লিষ্ট একটা সিস্টেম প্রকৃত ব্যবহারকারীর কাছে পাঠানো ঝুঁকিপূর্ণ।

এই চারটা বাধা Production Release Checklist (অংশ ২.২৬)-এর ক্রম অনুসরণ করে একে একে বন্ধ করাই পরবর্তী যৌক্তিক ধাপ।
