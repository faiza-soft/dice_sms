-- AlterTable: apiKeyEncrypted becomes real (an admin-set, AES-256-GCM
-- encrypted credential) instead of an unused placeholder string, so it's
-- now nullable — null genuinely means "not configured, falls back to the
-- server's environment variable". apiUsernameEncrypted is new, for
-- Tell A Bot's paired "user" value (null everywhere else).
ALTER TABLE "provider_accounts" ADD COLUMN     "apiUsernameEncrypted" TEXT,
ALTER COLUMN "apiKeyEncrypted" DROP NOT NULL;
