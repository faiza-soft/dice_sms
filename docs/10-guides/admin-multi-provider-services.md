# একই সার্ভিস একাধিক provider দিয়ে manage করা (Facebook উদাহরণ)

একটা জিনিস শুরুতেই পরিষ্কার করে নেওয়া ভালো: এই সিস্টেমে **এক Service row সবসময় ঠিক একটা provider-এর সাথেই map করা থাকে।** একই বাস্তব প্রোডাক্ট (যেমন Facebook) দুইটা provider থেকে বিক্রি করতে চাইলে, দুইটা **আলাদা** Service row বানিয়ে একই `familyKey` দিয়ে একসাথে group করা হয় — একটা row-এর ভেতর একাধিক provider গুঁজে দেওয়ার কোনো upyay/বাটন নেই (ইচ্ছাকৃতভাবে নেই, ডিজাইনের অংশ)।

## ১. নতুন multi-provider service শুরু থেকে যোগ করা

ধরা যাক "Signal" নামের একটা সার্ভিস Durian আর Tell A Bot — দুই provider থেকেই বিক্রি করতে চান।

**প্রথম provider (Durian) যোগ করুন:**
1. Admin Panel → **Services** → **"Add Service"** বাটনে ক্লিক করুন
2. "1. Provider" dropdown থেকে **Durian** বাছুন
3. Durian-এর কোনো live catalog নেই (ওদের API-তে country-wise stock count আছে, কিন্তু service-list না) — তাই catalog dropdown আসবে না, সরাসরি "enter service details manually" দেখাবে। **Provider's service code** আর **Cost to us (wholesale)** হাতে টাইপ করুন (Durian-এর নিজস্ব ড্যাশবোর্ড/ডকুমেন্টেশন থেকে এই কোড জেনে নিতে হবে)
4. "What the customer pays" — retail price (শুধু creation-এর সময়ই এটা লেখা যায়, পরে এটা provider cost থেকে auto-calculate হয়, edit করা যায় না)
5. **"Add Service"** চাপুন — এখন একটা Service row তৈরি হলো (ধরুন code: `signal`)

> শুধু **Tell A Bot**-এর জন্যই real live catalog picker কাজ করে (ওদের `list_services` API থাকায়) — Durian-সহ বাকি সব provider-এ manual entry।

**দ্বিতীয় provider (Tell A Bot) একই নামে আবার যোগ করুন:**
1. আবার **"Add Service"** চাপুন
2. "1. Provider" থেকে এবার **Tell A Bot** বাছুন
3. Tell A Bot-এর catalog থেকে Signal বাছুন
4. Submit করলে system দেখবে — "Signal" নামে একটা active service ইতিমধ্যে আছে (যেটা মাত্রই Durian দিয়ে বানালেন) — একটা warning/confirm dialog আসবে: *"এটা কি সত্যিই একই প্রোডাক্ট?"*
5. **হ্যাঁ, একই প্রোডাক্ট** — এটাই confirm করুন (এটাই আসলে চাইছি, তাই সামনে এগিয়ে যান) — এখন দ্বিতীয় একটা Service row তৈরি হলো (ধরুন code: `signal-tellabot`), যার সাথে Tell A Bot map করা

**এখন দুটো row-কে family হিসেবে group করুন:**
1. Services টেবিলে যেকোনো একটা "Signal" row-এর **Edit** (পেনসিল আইকন) ক্লিক করুন
2. "Family key" ফিল্ডে **primary** হিসেবে যেটা রাখতে চান তার code লিখুন (যেমন `signal`)
3. Save করুন — তারপর **অপর** Signal row-টাও Edit করে একই Family key (`signal`) বসিয়ে Save করুন

এখন দুটো row-ই একই family-তে — customer `/pricing`-এ "Signal" একবারই দেখবে, ভেতরে দুটো price option (Durian-এর আর Tell A Bot-এর) থাকবে, provider-এর নাম না দেখিয়ে শুধু দাম দেখাবে।

> টিপ: দুটোর বেশি provider map করতে চাইলে একই প্রসেস আবার রিপিট করুন — প্রতিটা নতুন provider-এর জন্য নতুন একটা Service row বানিয়ে, একই familyKey দিয়ে group করুন।

> **State/area-code selector**: Tell A Bot-এর mapping যেই Service row-এই থাকুক (primary হোক বা sibling), rent করার সময় "State (optional)" dropdown ঠিকমতো দেখাবে এবং কাজ করবে — family-র ভেতরে কোন row-টা area-code সাপোর্ট করে সেটাই matter করে, সেটা primary কিনা তা না। (আগে একটা bug ছিল যেখানে Tell A Bot mapping sibling row-এ থাকলে State picker হাইড হয়ে যেত — এখন ঠিক করা হয়েছে।)

## ২. বিদ্যমান multi-provider family-র cost/visibility manage করা

1. বাম পাশের menu থেকে **Services** এ যান
2. Search box এ "Facebook" লিখে search করুন
3. টেবিলে Facebook family-র প্রতিটা member আলাদা row হিসেবে দেখাবে (Facebook — Durian, Facebook — Tell A Bot, Facebook-M, Facebook新 ইত্যাদি), প্রতিটার পাশে:
   - একটা cost input (provider-এর wholesale cost বদলানো যায়)
   - একটা "Hidden" checkbox (চেক করলে ওই নির্দিষ্ট row-এর price customer-কে আর দেখাবে না, provider active-ই থাকবে)
   - একটা "Save" বাটন — cost/hidden বদলালে এটায় ক্লিক করতে হবে
4. যেকোনো একটা row-এর cost বদলে Save দিন — সাথে সাথেই save হয়ে যাবে, আর retail price-ও automatic নতুন করে calculate হয়ে যাবে (cost + margin)
5. "Hidden" checkbox টিক দিয়ে Save করুন — এরপর `/pricing` পেজে গিয়ে Facebook খুলে দেখুন, সেই row-এর price আর list এ নেই

## ৩. পুরো Family একসাথে দেখতে/manage করতে

1. Facebook family-র যেকোনো একটা row-এর "Edit" (পেনসিল আইকন) ক্লিক করুন
2. মোডাল এর নিচের দিকে "Family key" ফিল্ডের নিচে একটা "Family pricing" section দেখবেন — এখানে family-র সব member-এর সব provider mapping একসাথে দেখাবে, এক জায়গা থেকেই সব edit করতে পারবেন

## ৪. "Families" tab দিয়ে পুরো list দেখতে

1. Services পেজের উপরে "Services | Families" toggle আছে — "Families" এ ক্লিক করলে সব existing family এর list দেখবেন একসাথে

## ৫. একটা নির্দিষ্ট provider-এর সব সার্ভিস দেখতে (Provider filter)

1. Services পেজের Search box-এর পাশে একটা **Provider dropdown** আছে ("All Providers" ডিফল্ট)
2. Durian বা Tell A Bot বাছলে শুধু সেই provider-এ map করা সার্ভিসগুলো দেখাবে, আর নিচে pagination-এ মোট সংখ্যাও (যেমন "Total: 770") দেখা যাবে
3. Search box আর এই filter একসাথেও কাজ করে — কোনো একটা provider-এর ভেতরে নাম দিয়ে খুঁজতেও পারবেন

এটা দরকার হয় কারণ সার্ভিসের নাম/code দিয়ে search করলে provider-এর নাম সেখানে থাকে না (যেমন "tellabot" লিখে search করলে Tell A Bot-এর বেশিরভাগ সার্ভিসই পাওয়া যাবে না, কারণ তাদের নামে "tellabot" শব্দটা নেই) — এই dropdown-ই একমাত্র সঠিক উপায় একটা provider-এর সব সার্ভিস এক সাথে দেখার।

নিজে করে দেখুন, কোথাও আটকালে বলবেন।
