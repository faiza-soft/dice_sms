import { backendFetch } from '@/lib/serverApi';
import { AdminUsersClient } from '@/components/admin/AdminUsersClient';

const EMPTY_PAGE = { items: [], total: 0, page: 1, limit: 10, pageCount: 1 };

export default async function AdminUsersPage() {
  const res = await backendFetch('/admin/users?page=1&limit=10');
  const initialData = res.ok ? await res.json() : EMPTY_PAGE;

  return (
    <div className="flex h-full flex-col">
      <div className="mb-6 shrink-0">
        <h1 className="text-2xl font-bold text-slate-900">Users</h1>
        <p className="mt-1 text-sm text-slate-500">Every registered account — search, ban, and adjust balances.</p>
      </div>
      <AdminUsersClient initialData={initialData} />
    </div>
  );
}
