# User Guide

## Creating an Account

Go to **Sign Up**, enter your email and password (or use the **Sign in with Google** button), optionally enter a referral code if someone shared their link with you, and confirm you agree to the terms. You're taken straight to your dashboard — verifying your email is optional and not required to start using the service.

## Adding Funds

Go to **Wallet** and click **+ Add Funds**. Choose an amount, choose **Tether (USDT)** or **Bitcoin** as your payment method (card and PayPal are shown but not available yet), and you'll get a payment address to send to. Your balance updates automatically once the payment is confirmed on the network — you don't need to refresh or do anything else.

## Renting a Number

From your **Dashboard**, search for the service you need a number for (e.g. WhatsApp, Telegram) and click **Rent Number**. Your new rental appears in the active-rentals table with a countdown. **You are not charged yet.**

- If the verification code arrives before the countdown ends, it appears right in the table and your balance is debited for that rental's price.
- If nothing arrives before the countdown ends, the rental simply expires — **you are never charged for a number that didn't deliver a code.**

You can cancel a rental yourself at any time while it's still waiting.

## Checking Your History

**Rentals** (in the sidebar) shows your full rental history, searchable and filterable. **Stats** shows your totals — how many rentals, your success rate, total spend, and which services you use most.

## Referring Friends

Go to **Referrals** to find your personal referral link. Anyone who signs up through it and rents numbers earns you a 5% commission on their spending, for their first 40 days on the platform, up to $1,000 total per person you refer. Your earnings show up right in your wallet's transaction history.

## Securing Your Account

On your **Profile** page you can:
- Change your password.
- Turn on **two-factor authentication** — scan the QR code with an authenticator app (like Google Authenticator), then enter the 6-digit code it shows to confirm it's working.
- Generate an **API key** if you want to rent numbers programmatically from your own scripts.
- Permanently close your account under **Danger Zone** (this requires your password to confirm).

## Sending Money to Another User

Your Wallet's Add Funds modal has a **Transfer** tab for sending balance to another user by email. **This is currently not usable by anyone:** transfers require an account-level `transfersEnabled` flag that defaults to off, and — as of this writing — there is no self-service toggle or admin control anywhere in the product to turn it on. See [`../11-maintenance/known-limitations.md`](../11-maintenance/known-limitations.md).

## Getting Help

The **Contact** page has a form and support email. The **FAQ** page covers the most common billing, account, and API questions.
