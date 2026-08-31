import { backendFetch } from '@/lib/serverApi';
import { AdminAuditLogClient } from '@/components/admin/AdminAuditLogClient';
import { DashboardPageHeader } from '@/components/DashboardPageHeader';

const EMPTY_PAGE = { items: [], total: 0, page: 1, limit: 20, pageCount: 1 };

export default async function AdminAuditLogPage() {
  const res = await backendFetch('/admin/audit-log?page=1&limit=20');
  const initialData = res.ok ? await res.json() : EMPTY_PAGE;

  return (
    <div className="flex h-full flex-col">
      <DashboardPageHeader title="Audit Log" subtitle="Every admin action, in order." />
      <AdminAuditLogClient initialData={initialData} />
    </div>
  );
}
