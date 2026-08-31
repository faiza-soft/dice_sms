import { backendFetch } from '@/lib/serverApi';
import { AdminFraudClient } from '@/components/admin/AdminFraudClient';
import { DashboardPageHeader } from '@/components/DashboardPageHeader';

const EMPTY_PAGE = { items: [], total: 0, page: 1, limit: 20, pageCount: 1 };

export default async function AdminFraudPage() {
  const res = await backendFetch('/admin/fraud?page=1&limit=20');
  const initialData = res.ok ? await res.json() : EMPTY_PAGE;

  return (
    <div className="flex h-full flex-col">
      <DashboardPageHeader
        title="Fraud & Risk"
        subtitle="Automated signals for admin review — shared signup IPs and unusual rental velocity, checked hourly. Flag only, never auto-acted-on."
      />
      <AdminFraudClient initialData={initialData} />
    </div>
  );
}
