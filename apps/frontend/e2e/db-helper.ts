import { Client } from 'pg';

// Host-side connection to the same dev Postgres every other verification
// pass this project has used (docker-compose.yml maps container 5432 to
// host 5434 specifically to avoid clashing with a native Postgres install
// or another project's container). Only ever used here for two things a
// real browser session genuinely can't do on its own: reading the dev-only
// email-verification code (which the app only logs, never emails, without
// real SMTP credentials) and cleaning up the test account afterward — the
// same "verify via direct DB access, matching what a real click would do"
// pattern used manually (curl + a one-off node script) earlier in this
// project's own QA passes, just made repeatable here.
const CONNECTION_STRING =
  process.env.E2E_DATABASE_URL ?? 'postgresql://odosms:odosms_dev_password@localhost:5434/odosms';

async function withClient<T>(fn: (client: Client) => Promise<T>): Promise<T> {
  const client = new Client({ connectionString: CONNECTION_STRING });
  await client.connect();
  try {
    return await fn(client);
  } finally {
    await client.end();
  }
}

/** Mirrors what clicking the real verification link/code does — this test never has a real inbox to read it from. */
export async function markEmailVerified(email: string): Promise<void> {
  await withClient((client) =>
    client.query('UPDATE users SET "emailVerifiedAt" = now() WHERE email = $1', [email]),
  );
}

/** Test-only funding — no real crypto deposit gateway is configured in this environment (see wallet.deposit's own graceful 503 when it isn't). */
export async function fundWallet(email: string, cents: number): Promise<void> {
  await withClient((client) =>
    client.query('UPDATE users SET "balanceCents" = $2 WHERE email = $1', [email, cents]),
  );
}

/**
 * Full teardown for one test account — mirrors the exact child-table order
 * this project's manual smoke-test cleanup already established (rentals'
 * sms_codes before rentals, then every other FK-referencing table, then
 * the user itself).
 */
export async function deleteTestUser(email: string): Promise<void> {
  await withClient(async (client) => {
    const { rows } = await client.query<{ id: string }>('SELECT id FROM users WHERE email = $1', [email]);
    const userId = rows[0]?.id;
    if (!userId) return;

    await client.query(
      'DELETE FROM sms_codes WHERE "rentalId" IN (SELECT id FROM rentals WHERE "userId" = $1)',
      [userId],
    );
    await client.query('DELETE FROM rentals WHERE "userId" = $1', [userId]);
    await client.query('DELETE FROM transactions WHERE "userId" = $1', [userId]);
    await client.query('DELETE FROM webhooks WHERE "userId" = $1', [userId]);
    await client.query('DELETE FROM notifications WHERE "userId" = $1', [userId]);
    await client.query('DELETE FROM fraud_flags WHERE "userId" = $1', [userId]);
    await client.query('DELETE FROM push_devices WHERE "userId" = $1', [userId]);
    await client.query('DELETE FROM pending_deposits WHERE "userId" = $1', [userId]);
    await client.query('DELETE FROM password_reset_tokens WHERE "userId" = $1', [userId]);
    await client.query('DELETE FROM email_verification_tokens WHERE "userId" = $1', [userId]);
    await client.query('DELETE FROM two_factor_codes WHERE "userId" = $1', [userId]);
    await client.query(
      'DELETE FROM referrals WHERE "referrerId" = $1 OR "referredId" = $1',
      [userId],
    );
    await client.query('DELETE FROM users WHERE id = $1', [userId]);
  });
}
