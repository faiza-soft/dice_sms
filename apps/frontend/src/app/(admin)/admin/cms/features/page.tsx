import { backendFetch } from '@/lib/serverApi';
import { AdminFeaturesClient } from '@/components/admin/AdminFeaturesClient';
import { DashboardPageHeader } from '@/components/DashboardPageHeader';

const EMPTY_PAGE = { items: [], total: 0, page: 1, limit: 10, pageCount: 1 };

export default async function AdminFeaturesPage() {
  const res = await backendFetch('/admin/features?page=1&limit=10');
  const initialData = res.ok ? await res.json() : EMPTY_PAGE;

  return (
    <div className="flex h-full flex-col">
      <DashboardPageHeader title="Features" subtitle="Manage the feature list shown on the public Features page." />
      <AdminFeaturesClient initialData={initialData} />
    </div>
  );
}
