# Facebook এর multiple provider (Durian + Tell A Bot) manage করার steps

1. Admin Panel এ login করুন (hasan9585@gmail.com / 123456)
2. বাম পাশের menu থেকে **Services** এ যান
3. Search box এ "Facebook" লিখে search করুন
4. Table এ Facebook এর row এ "Provider" column দেখুন — এখানে Durian ও Tell A Bot দুটোই আলাদা আলাদা row আকারে দেখাবে, প্রতিটার পাশে:
   - একটা cost input (এখানে provider এর wholesale cost বদলাতে পারবেন)
   - একটা "Hidden" checkbox (এটা চেক করলে ওই নির্দিষ্ট provider এর price customer কে আর দেখাবে না, কিন্তু provider active-ই থাকবে)
   - একটা "Save" বাটন — cost/hidden বদলালে এটায় ক্লিক করতে হবে
5. যেকোনো একটা provider এর cost বদলে Save দিন — দেখবেন সাথে সাথে save হয়ে যাচ্ছে
6. "Hidden" checkbox টিক দিয়ে Save করুন — এরপর `/pricing` পেজে গিয়ে Facebook খুলে দেখুন, সেই provider এর price আর list এ নেই

## পুরো Family (Facebook + Facebook-M + Facebook新) একসাথে দেখতে/manage করতে

1. Facebook এর row এ "Edit" (পেনসিল আইকন) ক্লিক করুন
2. মোডাল এর নিচের দিকে "Family key" ফিল্ডের নিচে একটা "Family pricing" section দেখবেন — এখানে Facebook, Facebook-M, Facebook新 — তিনটারই সব provider mapping একসাথে দেখাবে, এক জায়গা থেকেই সব edit করতে পারবেন

## নতুন "Families" tab দিয়ে পুরো list দেখতে

1. Services পেজের উপরে "Services | Families" toggle আছে — "Families" এ ক্লিক করলে সব existing family এর list দেখবেন একসাথে

নিজে করে দেখুন, কোথাও আটকালে বলবেন।
