-- AlterTable: additive columns only, safe defaults for existing rows.
ALTER TABLE "blog_posts"
  ADD COLUMN "category" TEXT NOT NULL DEFAULT 'Announcement',
  ADD COLUMN "authorName" TEXT NOT NULL DEFAULT 'Platform Operations',
  ADD COLUMN "authorRole" TEXT NOT NULL DEFAULT 'Team';
