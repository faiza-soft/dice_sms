-- DropForeignKey
ALTER TABLE "push_devices" DROP CONSTRAINT "push_devices_userId_fkey";

-- DropTable
DROP TABLE "push_devices";

-- DropEnum
DROP TYPE "PushPlatform";
