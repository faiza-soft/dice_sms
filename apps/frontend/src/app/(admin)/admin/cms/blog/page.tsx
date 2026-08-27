import { backendFetch } from '@/lib/serverApi';
import { AdminBlogClient } from '@/components/admin/AdminBlogClient';

const EMPTY_PAGE = { items: [], total: 0, page: 1, limit: 10, pageCount: 1 };

export default async function AdminBlogPage() {
  const res = await backendFetch('/admin/blog?page=1&limit=10');
  const initialData = res.ok ? await res.json() : EMPTY_PAGE;

  return <AdminBlogClient initialData={initialData} />;
}
