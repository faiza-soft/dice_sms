-- AlterTable
ALTER TABLE "provider_service_map" ADD COLUMN     "stockCount" INTEGER;

-- AlterTable
ALTER TABLE "services" ADD COLUMN     "stockPaused" BOOLEAN NOT NULL DEFAULT false;
