-- Removes the "Suggest a Service" feature entirely (public submission
-- page, admin review page, and the API behind both) — the table was
-- empty in every environment this was checked against.
-- DropForeignKey
ALTER TABLE "service_suggestions" DROP CONSTRAINT "service_suggestions_userId_fkey";

-- DropTable
DROP TABLE "service_suggestions";

-- DropEnum
DROP TYPE "SuggestionStatus";
