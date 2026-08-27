import { backendFetch } from '@/lib/serverApi';
import { AdminUsersClient } from '@/components/admin/AdminUsersClient';

const EMPTY_PAGE = { items: [], total: 0, page: 1, limit: 10, pageCount: 1 };

export default async function AdminUsersPage() {
  const res = await backendFetch('/admin/users?page=1&limit=10');
  const initialData = res.ok ? await res.json() : EMPTY_PAGE;

  return <AdminUsersClient initialData={initialData} />;
}
