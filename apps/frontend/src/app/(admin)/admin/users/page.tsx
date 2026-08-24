import { backendFetch } from '@/lib/serverApi';
import { AdminUsersClient } from '@/components/admin/AdminUsersClient';

export default async function AdminUsersPage() {
  const res = await backendFetch('/admin/users');
  const users = res.ok ? await res.json() : [];

  return (
    <div>
      <h1 className="text-xl font-semibold mb-6">Users</h1>
      <AdminUsersClient initialUsers={users} />
    </div>
  );
}
