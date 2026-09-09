-- AlterTable: priority is removed — routing order between Active providers
-- now follows createdAt (newest first, see ProviderRouterService.getAvailable())
-- instead of an admin-set number, per the "at most 3 possible providers ever"
-- simplification.
ALTER TABLE "provider_accounts" DROP COLUMN "priority";
