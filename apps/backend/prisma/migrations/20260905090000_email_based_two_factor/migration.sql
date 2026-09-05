-- Switches two-factor authentication from an authenticator-app (TOTP)
-- scheme to an email-delivered one-time code. No persistent secret is
-- needed for email codes, so twoFactorSecret is dropped; two_factor_codes
-- holds the short-lived, single-use codes themselves (hashed, like
-- email_verification_tokens' codeHash).
--
-- Anyone with 2FA currently enabled keeps twoFactorEnabled = true and will
-- simply get an emailed code on their next login instead of being asked
-- for an authenticator-app code — no re-enrollment needed.

ALTER TABLE "users" DROP COLUMN "twoFactorSecret";

CREATE TABLE "two_factor_codes" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "codeHash" TEXT NOT NULL,
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "usedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "two_factor_codes_pkey" PRIMARY KEY ("id")
);

ALTER TABLE "two_factor_codes" ADD CONSTRAINT "two_factor_codes_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
