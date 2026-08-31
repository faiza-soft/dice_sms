import { backendFetch } from '@/lib/serverApi';
import { AdminUsersClient } from '@/components/admin/AdminUsersClient';
import { DashboardPageHeader } from '@/components/DashboardPageHeader';

const EMPTY_PAGE = { items: [], total: 0, page: 1, limit: 10, pageCount: 1 };

export default async function AdminUsersPage() {
  const res = await backendFetch('/admin/users?page=1&limit=10');
  const initialData = res.ok ? await res.json() : EMPTY_PAGE;

  return (
    <div className="flex h-full flex-col">
      <DashboardPageHeader title="Users" subtitle="Every registered account — search, ban, and adjust balances." />
      <AdminUsersClient initialData={initialData} />
    </div>
  );
}
