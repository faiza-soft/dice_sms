-- CreateTable
CREATE TABLE "service_bookmarks" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "serviceId" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "service_bookmarks_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "service_bookmarks_userId_idx" ON "service_bookmarks"("userId");

-- CreateIndex
CREATE UNIQUE INDEX "service_bookmarks_userId_serviceId_key" ON "service_bookmarks"("userId", "serviceId");

-- AddForeignKey
ALTER TABLE "service_bookmarks" ADD CONSTRAINT "service_bookmarks_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "service_bookmarks" ADD CONSTRAINT "service_bookmarks_serviceId_fkey" FOREIGN KEY ("serviceId") REFERENCES "services"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
