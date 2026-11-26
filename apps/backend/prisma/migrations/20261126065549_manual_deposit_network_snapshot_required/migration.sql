/*
  Warnings:

  - Made the column `networkAddress` on table `manual_deposits` required. This step will fail if there are existing NULL values in that column.
  - Made the column `networkCoin` on table `manual_deposits` required. This step will fail if there are existing NULL values in that column.
  - Made the column `networkLabel` on table `manual_deposits` required. This step will fail if there are existing NULL values in that column.

*/
-- AlterTable
ALTER TABLE "manual_deposits" ALTER COLUMN "networkAddress" SET NOT NULL,
ALTER COLUMN "networkCoin" SET NOT NULL,
ALTER COLUMN "networkLabel" SET NOT NULL;
