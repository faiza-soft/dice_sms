-- AlterTable
ALTER TABLE "blog_posts" ADD COLUMN     "coverImageUrl" TEXT,
ALTER COLUMN "isPublished" SET DEFAULT true;
