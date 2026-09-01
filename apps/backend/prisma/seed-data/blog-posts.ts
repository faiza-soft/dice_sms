/**
 * 10 real, grounded blog posts — every claim matches a feature that's
 * actually built (see docs/COMPLETE_SOFTWARE_DOCUMENTATION.md and the
 * Feature seed rows in ../seed.ts), nothing aspirational. Cover images are
 * stock photography from Unsplash (images.unsplash.com), verified reachable
 * before being used here.
 *
 * publishedAt is spread out weekly so the list page reads as an active blog
 * rather than 10 posts dropped on the same day — upsert is by slug, so
 * re-running the seed never changes these dates once a post exists.
 */

export const blogPosts = [
  {
    slug: 'pay-only-on-success-explained',
    title: 'Why "pay only on success" changes how you should think about OTP numbers',
    excerpt:
      "Most number-rental services charge you the moment you rent, code or no code. DiceSMS doesn't — here's what that actually means for your wallet.",
    coverImageUrl: 'https://images.unsplash.com/photo-1556742049-0cfed4f6a45d?w=1200&q=80',
    publishedAt: '2026-08-28T09:00:00Z',
    content: `
<p>Rent a number, wait for a code, get charged whether or not it shows up — that's how most SMS-verification services work, and it means every rental is a small bet against a provider you don't control.</p>
<p>DiceSMS short-term rentals work differently: your balance is only debited the moment a verification code actually arrives. Rent a number for WhatsApp, wait it out, and if nothing comes through, your credits are untouched — automatically, no support ticket required.</p>
<h2>Why this is possible</h2>
<p>It's possible because the billing hook lives at the same point as the code-delivery event, not at the rental-creation event. The system doesn't "trust" that a number will work and bill upfront — it waits for proof.</p>
<h2>What it doesn't cover</h2>
<p>This guarantee is about code delivery, not about whether the destination service (WhatsApp, Telegram, etc.) accepts the number for verification in the first place — that decision belongs to the destination service. But once a number is accepted and a code is requested, you're covered either way: code arrives, you pay; it doesn't, you don't.</p>
<h2>Long-Term Rentals are the exception</h2>
<p>This no-code-no-charge model applies to short-term rentals. Long-Term Rental (LTR) works differently — you're keeping a number reserved for repeat verifications over time, so it bills daily while active, independent of any single code. Cancel it whenever you no longer need the number.</p>
`.trim(),
  },
  {
    slug: 'whatsapp-verification-without-your-real-number',
    title: 'WhatsApp verification without your real number: a step-by-step guide',
    excerpt: 'Testing an integration, running a second account, or just avoiding another spam vector — here\'s the exact flow.',
    coverImageUrl: 'https://images.unsplash.com/photo-1563986768609-322da13575f3?w=1200&q=80',
    publishedAt: '2026-08-21T09:00:00Z',
    content: `
<p>WhatsApp — like most apps — asks for a phone number before it asks for anything else. That's fine if you're setting up your own primary line. It's a different situation if you're testing an integration, running a secondary business line, or just don't want another app holding your real number.</p>
<h2>The flow</h2>
<ol>
<li>From the dashboard, open the service picker and search "WhatsApp."</li>
<li>Rent a number — you'll see the price and a countdown for the rental window.</li>
<li>Enter the rented number into WhatsApp's own signup flow, exactly as WhatsApp displays it.</li>
<li>Request the code from WhatsApp, then check back on your DiceSMS rental — the code appears there as soon as it's received.</li>
<li>Enter the code into WhatsApp. Done.</li>
</ol>
<h2>If nothing arrives</h2>
<p>Some destination services occasionally reject rented numbers at their own discretion, independent of DiceSMS. If a code never arrives within the rental window, you're not charged for that rental — see our <a href="/blog/pay-only-on-success-explained">pay-only-on-success post</a> for exactly how that works.</p>
`.trim(),
  },
  {
    slug: 'ltr-vs-short-term-rental',
    title: 'Long-Term Rental vs. short-term: which one do you actually need',
    excerpt: 'One is billed per code, the other per day. Here\'s how to tell which fits your use case.',
    coverImageUrl: 'https://images.unsplash.com/photo-1518186285589-2f7649de83e0?w=1200&q=80',
    publishedAt: '2026-08-14T09:00:00Z',
    content: `
<p>DiceSMS offers two different ways to hold a number, and picking the wrong one usually just means overpaying — not breaking anything.</p>
<h2>Short-term rental</h2>
<p>Use this for a one-off verification: signing up for an app, confirming a single purchase, testing a signup flow once. You pay per successful code, and only if a code actually arrives.</p>
<h2>Long-Term Rental (LTR)</h2>
<p>Use this when you need the same number to keep receiving codes over days or weeks — a service that re-verifies periodically, or an account you're actively maintaining. LTR bills a fixed amount daily while active, in exchange for keeping that specific number reserved to you instead of releasing it after one code.</p>
<h2>A simple rule of thumb</h2>
<p>If you'll need more than two or three codes from the same number within a week, LTR is usually cheaper than repeatedly renting short-term. If it's a single signup, short-term is simpler and you're never charged unless it works.</p>
<p>Either way, you can start an LTR and turn it off any time from the dashboard — no lock-in beyond the days you've already used.</p>
`.trim(),
  },
  {
    slug: 'funding-your-wallet-with-crypto',
    title: 'Funding your wallet with USDT or Bitcoin: a first-timer\'s guide',
    excerpt: 'DiceSMS deposits are crypto-first. Here\'s exactly what to expect the first time you add funds.',
    coverImageUrl: 'https://images.unsplash.com/photo-1620712943543-bcc4688e7485?w=1200&q=80',
    publishedAt: '2026-08-07T09:00:00Z',
    content: `
<p>If you've never funded a wallet with crypto before, the process is more predictable than it sounds — you're mostly just being careful about the address and the network.</p>
<h2>Steps</h2>
<ol>
<li>Open Wallet → Add Funds, and choose USDT or Bitcoin.</li>
<li>DiceSMS generates a one-time deposit address for that transaction, along with the exact expected amount.</li>
<li>Send the payment from your exchange or wallet app to that exact address, on the network shown — for USDT specifically, double-check you're sending on the right network, since USDT exists on several.</li>
<li>Once the transaction confirms on-chain, our payment processor reports it complete and your DiceSMS balance updates automatically — no manual "I've paid" button to click.</li>
</ol>
<h2>Why crypto-first</h2>
<p>Card processors are historically risk-averse toward this kind of business, so crypto is the primary, most reliable rail for funding here — matching how similar SMS-verification platforms have handled payments.</p>
<h2>One thing to watch</h2>
<p>Deposit addresses are generated per transaction and shouldn't be reused after that specific payment window. If in doubt, start a new deposit rather than sending to an old address a second time.</p>
`.trim(),
  },
  {
    slug: 'referral-program-5-percent-40-days',
    title: 'How the DiceSMS referral program pays you 5% for 40 days',
    excerpt: 'Every rental your referrals make for 40 days after they sign up earns you a cut, credited instantly. Here\'s the math.',
    coverImageUrl: 'https://images.unsplash.com/photo-1551288049-bebda4e38f71?w=1200&q=80',
    publishedAt: '2026-07-31T09:00:00Z',
    content: `
<p>The referral program is straightforward by design: share your link, and when someone signs up through it, you earn a cut of what they spend — for a limited window, not forever.</p>
<h2>The rules</h2>
<ul>
<li>You earn <strong>5%</strong> of every charged rental your referral makes.</li>
<li>This applies for <strong>40 days</strong> starting from their signup date.</li>
<li>Commission is credited to your wallet <strong>instantly</strong>, the moment their rental is charged — not batched, not delayed.</li>
<li>Earnings from a single referral are capped at <strong>$1,000 lifetime</strong>.</li>
</ul>
<h2>Where to find your link</h2>
<p>Your referral code and shareable link live on the Referrals page in your dashboard, along with a running list of everyone who's signed up through it and how much they've earned you so far.</p>
<h2>What doesn't count</h2>
<p>Self-referrals, duplicate accounts, and coordinated sign-up rings aren't how this is meant to be used — accounts found doing this can have referral rewards withheld. Normal word-of-mouth sharing is exactly what the program is for.</p>
`.trim(),
  },
  {
    slug: 'integrating-the-api-in-ten-minutes',
    title: 'Integrating the DiceSMS API in 10 minutes (with webhook delivery)',
    excerpt: 'A documented REST API, plus an sms-activate-compatible mode for zero-code-change migrations. Here\'s the fast path.',
    coverImageUrl: 'https://images.unsplash.com/photo-1571171637578-41bc2dd41cd2?w=1200&q=80',
    publishedAt: '2026-07-24T09:00:00Z',
    content: `
<p>If you're automating number rentals — for testing, for an internal tool, for anything that shouldn't require a human clicking through the dashboard — the API is built for exactly that.</p>
<h2>Two ways to integrate</h2>
<ol>
<li><strong>Native REST API</strong> — documented endpoints for renting a number, polling its status, and checking your wallet balance.</li>
<li><strong>Legacy-compatible mode</strong> — if you already have code written against the sms-activate-style API shape, point it at DiceSMS's compatible endpoint and it works with zero code changes.</li>
</ol>
<h2>Skip polling with webhooks</h2>
<p>Rather than polling a rental's status in a loop, register a webhook URL from your dashboard. The moment a code arrives, DiceSMS sends an HMAC-signed POST request to that URL — verify the signature, read the payload, done. It's faster than polling and uses a fraction of the requests.</p>
<h2>Getting your API key</h2>
<p>Your API key lives in account settings, and can be rotated instantly if it's ever exposed — rotating it invalidates the old key immediately, so there's no window where both an old leaked key and the new one work at once.</p>
`.trim(),
  },
  {
    slug: 'which-services-verify-fastest',
    title: 'Telegram, Google, Facebook: which platforms verify fastest',
    excerpt: 'Not every destination behaves the same way once you hand it a rented number. A practical comparison.',
    coverImageUrl: 'https://images.unsplash.com/photo-1607703703674-df96af81dffa?w=1200&q=80',
    publishedAt: '2026-07-17T09:00:00Z',
    content: `
<p>Every verification code has to travel from the destination service, through the SMS network, to the number you've rented — and different services behave differently once you give them that number.</p>
<h2>What actually affects speed</h2>
<p>Code delivery time depends on the destination service's own SMS-sending infrastructure and, for live (non-mock) provider accounts, the upstream SMS provider routing that specific number. DiceSMS's provider-abstraction layer is built to route around a failing upstream rather than leave a rental stuck — but the destination service is the one deciding when to send, and how.</p>
<h2>A general pattern</h2>
<p>In practice, large platforms with dedicated SMS infrastructure (the kind used for account verification at scale) tend to be the most consistent. Smaller or region-specific services can be more variable simply because they route through fewer redundant paths.</p>
<h2>If a code is slow</h2>
<p>Your rental window accounts for this — a code that arrives a little later still counts as a success, and you're only charged once it actually does. If the window closes with nothing received, nothing is deducted.</p>
`.trim(),
  },
  {
    slug: 'what-happens-when-a-code-doesnt-arrive',
    title: 'What happens when a code doesn\'t arrive (and why you\'re not charged)',
    excerpt: 'A rental that fails to deliver isn\'t a support ticket — it\'s handled automatically, by design.',
    coverImageUrl: 'https://images.unsplash.com/photo-1553877522-43269d4ea984?w=1200&q=80',
    publishedAt: '2026-07-10T09:00:00Z',
    content: `
<p>Sometimes a rented number just doesn't get a code — the destination service rejects the number, the upstream SMS route has a bad day, or the timing just doesn't line up inside the rental window. It happens, and DiceSMS is built around that being a normal outcome, not an exception that needs a support ticket.</p>
<h2>What actually happens</h2>
<p>Your wallet is never charged for a short-term rental unless a code is actually received. When a rental window closes with nothing delivered, the reservation simply expires — no deduction, no manual refund request needed, no back-and-forth with support.</p>
<h2>Why this matters more than it sounds</h2>
<p>It means the economics of trying a rental are asymmetric in your favor: the downside of "it didn't work" is zero cost, while the upside of "it worked" is exactly the price you saw upfront. That's a deliberate design choice, not a policy exception.</p>
<h2>The one case this doesn't cover</h2>
<p>Long-Term Rentals bill daily for keeping a number reserved, independent of any single code — because the value there is the reservation itself, not one delivery event. See our <a href="/blog/ltr-vs-short-term-rental">LTR vs. short-term guide</a> for the distinction.</p>
`.trim(),
  },
  {
    slug: 'account-security-2fa-api-keys-sessions',
    title: 'A practical guide to account security: 2FA, API key rotation, and sessions',
    excerpt: 'Three controls that actually matter for an account holding wallet balance — and how to use each one.',
    coverImageUrl: 'https://images.unsplash.com/photo-1605902711622-cfb43c4437b5?w=1200&q=80',
    publishedAt: '2026-07-03T09:00:00Z',
    content: `
<p>An account with wallet balance is worth securing properly — not with a wall of settings you'll never touch, but with a few controls that meaningfully reduce risk.</p>
<h2>1. Two-factor authentication</h2>
<p>Turn it on in account settings. It's a standard TOTP flow (works with any authenticator app), and it means a leaked password alone isn't enough to get into your account.</p>
<h2>2. API key rotation</h2>
<p>If you use the API and suspect a key was exposed — committed to a public repo, pasted somewhere it shouldn't be — rotate it immediately from settings. The old key stops working the instant the new one is issued.</p>
<h2>3. Session awareness</h2>
<p>Every request is validated per-session server-side, not just trusted off a long-lived token. If something looks wrong, sign out everywhere and sign back in — this invalidates every existing session at once.</p>
<h2>The habit that matters most</h2>
<p>None of these controls do much if the underlying password is weak or reused elsewhere. A unique password plus 2FA covers the overwhelming majority of real-world account-takeover attempts.</p>
`.trim(),
  },
  {
    slug: 'how-provider-failover-keeps-numbers-available',
    title: 'Behind the scenes: how provider failover keeps numbers available',
    excerpt: 'One upstream SMS provider going down shouldn\'t take the whole platform with it. Here\'s the layer that prevents that.',
    coverImageUrl: 'https://images.unsplash.com/photo-1573164713988-8665fc963095?w=1200&q=80',
    publishedAt: '2026-06-26T09:00:00Z',
    content: `
<p>Every number-rental platform ultimately depends on an upstream SMS provider somewhere — and any single upstream can have a bad day. DiceSMS doesn't route directly against one provider; it routes through a provider-abstraction layer built specifically so that one outage doesn't become the platform's outage.</p>
<h2>How it's structured</h2>
<p>Provider accounts are ranked by priority and health status. When a rental request comes in, the router picks the best available active provider for that service rather than hard-coding a single upstream — if one account's health degrades, traffic shifts away from it automatically.</p>
<h2>Why this is worth knowing as a user</h2>
<p>You don't need to think about any of this day-to-day — it's invisible by design. But it's the reason a single provider issue shows up as "this specific rental was slower than usual" instead of "the whole platform is down."</p>
<h2>The mock provider you might have seen in testing</h2>
<p>In development and demo environments, rentals can run against a mock provider that simulates the rent → poll → receive flow without touching a real SMS network — useful for testing an integration end-to-end before switching to live traffic.</p>
`.trim(),
  },
];
