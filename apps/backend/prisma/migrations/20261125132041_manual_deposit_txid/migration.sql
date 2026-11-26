/*
  Warnings:

  - You are about to drop the column `senderAddress` on the `manual_deposits` table. All the data in the column will be lost.
  - Added the required column `txId` to the `manual_deposits` table without a default value. This is not possible if the table is not empty.

*/
-- AlterTable
ALTER TABLE "manual_deposits" DROP COLUMN "senderAddress",
ADD COLUMN     "txId" TEXT NOT NULL;
