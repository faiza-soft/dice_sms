-- Drop the static_pages table: About/Terms/Privacy Policy are now static
-- content embedded directly in their page components instead of an
-- admin-editable CMS-backed table. The admin "Pages" management UI and
-- backend API (public GET /pages/:slug, admin CRUD) were fully removed.
DROP TABLE "public"."static_pages";
