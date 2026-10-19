-- Live author reference for blog posts — authorName/authorRole stay as a
-- frozen fallback (legacy posts, or a deleted author's account) rather than
-- the source of truth going forward. Additive and backward-compatible:
-- every existing row defaults to NULL (no reliable way to backfill which
-- admin wrote a given post from the stored name string alone).
ALTER TABLE "public"."blog_posts" ADD COLUMN "authorId" TEXT;

CREATE INDEX "blog_posts_authorId_idx" ON "public"."blog_posts"("authorId");

ALTER TABLE "public"."blog_posts" ADD CONSTRAINT "blog_posts_authorId_fkey"
  FOREIGN KEY ("authorId") REFERENCES "public"."users"("id")
  ON DELETE SET NULL ON UPDATE CASCADE;
