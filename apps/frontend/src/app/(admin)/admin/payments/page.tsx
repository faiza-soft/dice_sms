import { backendFetch } from '@/lib/serverApi';
import { AdminPaymentsClient } from '@/components/admin/AdminPaymentsClient';

const EMPTY_PAGE = { items: [], total: 0, page: 1, limit: 20, pageCount: 1 };

export default async function AdminPaymentsPage() {
  const res = await backendFetch('/admin/payments?page=1&limit=20');
  const initialData = res.ok ? await res.json() : EMPTY_PAGE;

  return <AdminPaymentsClient initialData={initialData} />;
}
