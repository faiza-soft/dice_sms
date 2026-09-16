import { test, expect } from '@playwright/test';
import { deleteTestUser, fundWallet, markEmailVerified } from './db-helper';

/**
 * The one real end-to-end smoke test TESTING_STRATEGY.md's action items
 * called for: signup → rent → wallet, through the actual browser UI
 * against the real running dev stack (docker compose), not mocked at any
 * layer. Two deliberate backdoors, both matching this project's own manual
 * QA pattern established earlier (curl + a one-off DB script): email
 * verification (this environment has no real SMTP, so there's no inbox to
 * read a code from) and wallet funding (no real crypto deposit gateway is
 * configured here either). Everything else — rent a real number against
 * the real mock provider, wait for it to actually deliver a code, see the
 * real balance debit — goes through the UI exactly as a user would.
 */
test.describe('signup → rent → wallet', () => {
  const email = `e2e_${Date.now()}@example.com`;
  const password = 'e2e-test-password-1';

  test.afterAll(async () => {
    await deleteTestUser(email);
  });

  test('full flow', async ({ page }) => {
    await test.step('sign up', async () => {
      await page.goto('/signup');
      await page.getByLabel('Email Address').fill(email);
      await page.getByLabel('Password', { exact: true }).fill(password);
      await page.getByLabel(/agree to the Terms/).check();
      await page.getByRole('button', { name: 'Create Account' }).click();
      await expect(page).toHaveURL(/\/verify-email/);
    });

    await test.step('verify email (DB backdoor — no real inbox in this environment) and log in', async () => {
      await markEmailVerified(email);
      await page.goto('/login');
      await page.getByLabel('Email Address').fill(email);
      await page.getByLabel('Password', { exact: true }).fill(password);
      await page.getByRole('button', { name: 'Sign In to Dashboard' }).click();
      await expect(page).toHaveURL(/\/dashboard/);
    });

    await test.step('fund the wallet (DB backdoor — no real deposit gateway in this environment) and confirm it shows', async () => {
      await fundWallet(email, 10_000); // $100.00
      await page.goto('/wallet');
      // Scoped to <main> — the TopBar (shared across every dashboard page)
      // shows a copy of the same balance figure, so an unscoped getByText
      // here is ambiguous (strict-mode violation) whenever both happen to
      // render the same amount.
      const main = page.getByRole('main');
      await expect(main.getByText('Available Balance')).toBeVisible();
      await expect(main.getByText('$100.00')).toBeVisible();
    });

    await test.step('rent a real number against the real mock provider', async () => {
      await page.goto('/rentals');
      await page.getByRole('button', { name: 'Rent Number' }).click();
      await page.getByPlaceholder('Search a service...').fill('Craigslist');
      await page.getByRole('button', { name: /Craigslist/ }).click();
      await page.getByRole('button', { name: /Get Number/ }).click();
      // The modal closes and the rentals list refreshes on success — no
      // error banner should ever appear.
      await expect(page.getByText('Could not rent a number right now.')).not.toBeVisible();
    });

    await test.step('wait for the mock provider to deliver a code (real polling, ~3-12s) and confirm the balance was debited', async () => {
      // MockProviderAdapter delivers after 3 polls at ~3s each — the
      // frontend's own rentals-list poll runs on the same 3s cadence, so
      // this is genuinely waiting on both, not a fixed sleep dressed up as
      // a wait.
      // exact: true — the page's own subtitle ("Manage your active and
      // previous...") also contains the substring "active", which a
      // case-insensitive partial match would ambiguously match too.
      await expect(page.getByText('Active', { exact: true })).toBeVisible({ timeout: 30_000 });
      // SMS Received now shows the actual code (not a "1 SMS" count) — its
      // "Waiting…" placeholder should be gone once a code has arrived.
      await expect(page.getByText('Waiting…')).not.toBeVisible();

      await page.goto('/wallet');
      // Craigslist costs 10 cents in the seeded catalog — $100.00 - $0.10.
      await expect(page.getByRole('main').getByText('$99.90')).toBeVisible();
    });
  });
});
