import { backendFetch } from '@/lib/serverApi';
import { AdminBlogClient } from '@/components/admin/AdminBlogClient';
import { DashboardPageHeader } from '@/components/DashboardPageHeader';

const EMPTY_PAGE = { items: [], total: 0, page: 1, limit: 10, pageCount: 1 };

export default async function AdminBlogPage() {
  const res = await backendFetch('/admin/blog?page=1&limit=10');
  const initialData = res.ok ? await res.json() : EMPTY_PAGE;

  return (
    <div className="flex h-full flex-col">
      <DashboardPageHeader title="Blog" subtitle="Manage posts shown on the public blog and the in-app News page." />
      <AdminBlogClient initialData={initialData} />
    </div>
  );
}
