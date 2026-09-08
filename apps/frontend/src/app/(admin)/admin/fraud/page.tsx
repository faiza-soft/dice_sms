import { backendFetch } from '@/lib/serverApi';
import { AdminFraudClient } from '@/components/admin/AdminFraudClient';

const EMPTY_PAGE = { items: [], total: 0, page: 1, limit: 20, pageCount: 1 };

export default async function AdminFraudPage() {
  const res = await backendFetch('/admin/fraud?page=1&limit=20');
  const initialData = res.ok ? await res.json() : EMPTY_PAGE;

  return <AdminFraudClient initialData={initialData} />;
}
