/**
 * Real Terms & Privacy Policy copy — grounded in what's actually built
 * (pay-on-success short-term billing, LTR daily auto-billing, NOWPayments
 * crypto-only wallet funding, the 5%/40-day/$1,000-lifetime-cap referral
 * program, the public + sms-activate-compatible API, HMAC webhook delivery,
 * argon2 password hashing, Google OAuth, Cloudinary avatar uploads). Not
 * fabricated boilerplate — every clause below describes a real, shipped
 * mechanism. It has not been reviewed by a lawyer; treat it as a real first
 * draft, not a legal sign-off. Same "About" copy in seed.ts is the model —
 * this is that same house style applied to Terms/Privacy.
 */

export const staticPages = [
  {
    // Just the lede paragraph — the rest of the old single-blob About copy
    // (the "what we build around" trio) is now hardcoded page structure
    // (value cards) in (public)/about/page.tsx instead of CMS HTML, same
    // way the Features page's card grid is structural while only its items
    // are DB-driven. Keeping this one paragraph CMS-editable is still useful
    // for tone/wording tweaks without a redeploy.
    slug: 'about',
    title: 'About',
    content: `
<p>Every signup form on the internet wants a phone number. Handing over your real one — to test an integration, try a service once, or just avoid another source of spam — is a small decision with a long tail. DiceSMS gives that form a number that works, receives the code, and then stops mattering.</p>
`.trim(),
  },
  {
    slug: 'terms',
    title: 'Terms and Conditions',
    content: `
<p>These Terms govern your use of DiceSMS — a platform for renting virtual phone numbers to receive SMS verification codes. By creating an account or using the API, you agree to them.</p>

<h2>1. Modification of Terms</h2>
<p>We may update these Terms as the platform changes. Material changes will be reflected here with an updated review date; continuing to use DiceSMS after a change means you accept the new version.</p>

<h2>2. Prohibited Activities</h2>
<p>You may not use a rented number for illegal activity, to defraud a third-party service, to create accounts en masse in violation of that service's own terms, or to abuse the referral program (self-referrals, fake accounts, or coordinated sign-up rings). We reserve the right to suspend or terminate any account engaged in these activities and to withhold associated balance.</p>

<h2>3. Accounts</h2>
<p>You're responsible for keeping your password and API key confidential. Enable two-factor authentication if you want an extra layer of protection — we support it, and recommend it for any account holding a meaningful balance. Report a compromised account or leaked API key immediately; a leaked key can be rotated instantly from your dashboard.</p>

<h2>4. Phone Numbers</h2>
<p>Numbers are rented, not sold — they remain available for reassignment after your rental window ends or after a successful long-term rental (LTR) is cancelled. Don't use a rented number as a permanent identity for a third-party account you intend to keep long-term unless you keep the LTR active; once released, a number's future SMS traffic is no longer yours to receive.</p>

<h2>5. Purchases, Cancellation &amp; Refunds</h2>
<p>Short-term rentals only charge your balance once a verification code actually arrives — if nothing arrives within the rental window, the hold is released automatically and nothing is deducted. Long-Term Rentals bill daily in advance while active; cancel anytime to stop future charges, but already-billed days are not refunded. Because pricing already builds in the no-code-no-charge guarantee, we don't offer manual refunds for rentals that simply didn't receive a code in time — that case is handled automatically, not by a support request.</p>

<h2>6. Additional Purchases &amp; Payments</h2>
<p>Wallet balance is funded with crypto (USDT or Bitcoin) through our payment processor. Deposits are credited once the transaction is confirmed on-chain and the payment gateway reports it complete — this is outside our direct control once a deposit is broadcast, so double-check the address and network before sending.</p>

<h2>7. 3DS Agreement</h2>
<p>DiceSMS does not currently process card payments, so 3-D Secure authentication does not apply to any transaction on the platform today. If card payments are added in the future, this section will be updated before that method goes live.</p>

<h2>8. Wallet Transfers</h2>
<p>Wallet-to-wallet transfers between DiceSMS accounts are a planned feature and are not enabled for all accounts yet. Where available, a transfer is final once confirmed — there is no automatic reversal for a transfer sent to the wrong recipient.</p>

<h2>9. Referral Program</h2>
<p>Share your referral link or code; when someone signs up through it, you earn 5% of every charged rental they make for 40 days after their signup, credited to your wallet the moment their rental is charged. Commission is capped at $1,000 lifetime per individual referral. Referral rewards may be withheld or reversed if the referred account is found to be fraudulent, a duplicate, or created solely to farm commission.</p>

<h2>10. Delivery</h2>
<p>"Delivery" here means the delivery of an SMS/OTP code to a rented number, not a physical product. Delivery time depends on the destination service and, for non-mock providers, the upstream SMS provider — we route through a provider-abstraction layer designed to fail over rather than leave a rental stuck, but we don't control the sending network end-to-end.</p>

<h2>11. Warranties Disclaimer</h2>
<p>DiceSMS is provided "as is." We don't guarantee that any specific third-party service (WhatsApp, Telegram, or any other destination) will accept a given number for verification, since that decision is made by the destination service, not by us.</p>

<h2>12. Severability Clause</h2>
<p>If any clause in these Terms is found unenforceable, the rest of the Terms remain in effect — only the unenforceable clause is removed or narrowed to the minimum extent necessary.</p>

<h2>13. Contact Us</h2>
<p>Questions about these Terms can be sent through the <a href="/contact">contact page</a>, or to the support email listed in your account settings.</p>
`.trim(),
  },
  {
    slug: 'privacy-policy',
    title: 'Privacy Policy',
    content: `
<p>This Privacy Policy explains what DiceSMS collects, why, and how it's handled. The short version: we collect what's needed to run the wallet, rentals, and referral program securely, and we don't sell your data.</p>

<h2>1. Introduction</h2>
<p>DiceSMS ("we", "us") operates a virtual phone number rental platform. This policy applies to the website, dashboard, and API.</p>

<h2>2. Consent</h2>
<p>By creating an account, you consent to the collection and use of information as described here. If you sign up with Google, you're also subject to Google's own privacy policy for that authentication flow.</p>

<h2>3. Information We Collect</h2>
<ul>
<li><strong>Account data</strong> — email address, an argon2-hashed password (we never store your plaintext password), and optionally a Google account identifier if you sign in with Google.</li>
<li><strong>Financial &amp; usage data</strong> — wallet balance, deposit and rental transaction history, referral relationships and commission earned.</li>
<li><strong>Security data</strong> — IP address and session metadata, used for fraud detection, rate limiting, and audit logging of admin actions.</li>
<li><strong>Optional profile data</strong> — a profile photo, if you choose to upload one (stored via Cloudinary, our image hosting provider).</li>
<li><strong>API data</strong> — if you register a webhook URL, we deliver rental events (e.g. a received code) to it via an HMAC-signed HTTP request.</li>
</ul>

<h2>4. How We Use Your Information</h2>
<p>We use this data to operate your account (rentals, wallet, referrals), secure it (fraud detection, two-factor authentication, session validation), communicate with you (verification emails, password resets, transactional notices sent via our mail provider), and calculate referral commission.</p>

<h2>5. Log Files</h2>
<p>Like most platforms, our servers log requests (IP address, timestamp, endpoint) for debugging, security monitoring, and abuse prevention. Log data is not used to build an advertising profile of you.</p>

<h2>6. Cookies &amp; Web Beacons</h2>
<p>We use a session cookie to keep you signed in. We don't run third-party advertising trackers or web beacons on the dashboard or API.</p>

<h2>7. Children's Information</h2>
<p>DiceSMS is not directed at children, and we don't knowingly collect data from anyone under 18. If you believe a minor has created an account, contact us and we'll remove it.</p>

<h2>8. Contact Us</h2>
<p>For any privacy question or data request, reach out through the <a href="/contact">contact page</a>, or the support email listed in your account settings.</p>
`.trim(),
  },
];
