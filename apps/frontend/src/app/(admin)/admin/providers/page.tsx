import { backendFetch } from '@/lib/serverApi';
import { AdminProvidersClient } from '@/components/admin/AdminProvidersClient';
import { DashboardPageHeader } from '@/components/DashboardPageHeader';

const EMPTY_PAGE = { items: [], total: 0, page: 1, limit: 10, pageCount: 1 };

export default async function AdminProvidersPage() {
  const res = await backendFetch('/admin/providers?page=1&limit=10');
  const initialData = res.ok ? await res.json() : EMPTY_PAGE;

  return (
    <div className="flex h-full flex-col">
      <DashboardPageHeader title="Providers" subtitle="Wholesale SMS provider accounts and their live health." />
      <AdminProvidersClient initialData={initialData} />
    </div>
  );
}
