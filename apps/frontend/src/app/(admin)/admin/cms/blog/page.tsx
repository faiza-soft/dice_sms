import { backendFetch } from '@/lib/serverApi';
import { AdminBlogClient } from '@/components/admin/AdminBlogClient';

export default async function AdminBlogPage() {
  const res = await backendFetch('/admin/blog');
  const posts = res.ok ? await res.json() : [];

  return <AdminBlogClient initialPosts={posts} />;
}
