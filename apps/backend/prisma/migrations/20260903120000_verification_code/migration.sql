-- Signup now emails a 6-digit code alongside the verification link, so
-- someone can type the code instead of clicking through (useful when the
-- link opens in a different browser to the one they signed up in).
--
-- Nullable: rows created before this are link-only and stay valid.
ALTER TABLE "email_verification_tokens" ADD COLUMN "codeHash" TEXT;
