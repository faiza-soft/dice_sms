import { backendFetch } from '@/lib/serverApi';
import { AdminPaymentsClient } from '@/components/admin/AdminPaymentsClient';
import { DashboardPageHeader } from '@/components/DashboardPageHeader';

const EMPTY_PAGE = { items: [], total: 0, page: 1, limit: 10, pageCount: 1 };

export default async function AdminPaymentsPage() {
  const res = await backendFetch('/admin/payments?page=1&limit=10');
  const initialData = res.ok ? await res.json() : EMPTY_PAGE;

  return (
    <div className="flex h-full flex-col">
      <DashboardPageHeader title="Payments" subtitle="Every deposit and rental charge across all users." />
      <AdminPaymentsClient initialData={initialData} />
    </div>
  );
}
