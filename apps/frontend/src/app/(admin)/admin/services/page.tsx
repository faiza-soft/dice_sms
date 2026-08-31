import { backendFetch } from '@/lib/serverApi';
import { AdminServicesClient } from '@/components/admin/AdminServicesClient';
import { DashboardPageHeader } from '@/components/DashboardPageHeader';

const EMPTY_PAGE = { items: [], total: 0, page: 1, limit: 10, pageCount: 1 };

export default async function AdminServicesPage() {
  const res = await backendFetch('/admin/services?page=1&limit=10');
  const initialData = res.ok ? await res.json() : EMPTY_PAGE;

  return (
    <div className="flex h-full flex-col">
      <DashboardPageHeader title="Services & Pricing" subtitle="Manage every service DiceSMS resells, its retail price, and provider mapping." />
      <AdminServicesClient initialData={initialData} />
    </div>
  );
}
