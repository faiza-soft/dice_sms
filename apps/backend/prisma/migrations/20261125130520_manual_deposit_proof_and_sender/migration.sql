/*
  Warnings:

  - You are about to drop the column `reference` on the `manual_deposits` table. All the data in the column will be lost.
  - Added the required column `proofImageUrl` to the `manual_deposits` table without a default value. This is not possible if the table is not empty.
  - Added the required column `senderAddress` to the `manual_deposits` table without a default value. This is not possible if the table is not empty.

*/
-- AlterTable
ALTER TABLE "manual_deposits" DROP COLUMN "reference",
ADD COLUMN     "proofImageUrl" TEXT NOT NULL,
ADD COLUMN     "senderAddress" TEXT NOT NULL;
