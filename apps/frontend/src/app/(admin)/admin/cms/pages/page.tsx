import { backendFetch } from '@/lib/serverApi';
import { AdminPagesClient } from '@/components/admin/AdminPagesClient';

export default async function AdminPagesPage() {
  const res = await backendFetch('/admin/pages');
  const pages = res.ok ? await res.json() : [];

  return <AdminPagesClient initialPages={pages} />;
}
