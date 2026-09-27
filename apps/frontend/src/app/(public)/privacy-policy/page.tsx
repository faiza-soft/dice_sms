import { LegalPage } from '@/components/marketing/LegalPage';

const CONTENT = `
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
`;

export default function PrivacyPolicyPage() {
  return <LegalPage title="Privacy Policy" lastUpdated="September 26, 2026" content={CONTENT} />;
}
