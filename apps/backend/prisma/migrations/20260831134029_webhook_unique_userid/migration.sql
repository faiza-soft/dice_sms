/*
  Warnings:

  - A unique constraint covering the columns `[userId]` on the table `webhooks` will be added. If there are existing duplicate values, this will fail.
  - Dry-run confirmed via `select "userId", count(*) from webhooks group by "userId" having count(*) > 1;` returning 0 rows before this migration was written.

*/
-- DropIndex
DROP INDEX "webhooks_userId_idx";

-- CreateIndex
CREATE UNIQUE INDEX "webhooks_userId_key" ON "webhooks"("userId");
