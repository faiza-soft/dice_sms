-- CreateTable
CREATE TABLE "announcement_banner" (
    "id" TEXT NOT NULL DEFAULT 'singleton',
    "message" TEXT NOT NULL DEFAULT '',
    "isEnabled" BOOLEAN NOT NULL DEFAULT false,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "announcement_banner_pkey" PRIMARY KEY ("id")
);
