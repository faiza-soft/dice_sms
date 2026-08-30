import { backendFetch } from '@/lib/serverApi';
import { AdminAuditLogClient } from '@/components/admin/AdminAuditLogClient';

const EMPTY_PAGE = { items: [], total: 0, page: 1, limit: 20, pageCount: 1 };

export default async function AdminAuditLogPage() {
  const res = await backendFetch('/admin/audit-log?page=1&limit=20');
  const initialData = res.ok ? await res.json() : EMPTY_PAGE;

  return (
    <div className="flex h-full flex-col">
      <div className="mb-6 shrink-0">
        <h1 className="text-2xl font-bold text-slate-900">Audit Log</h1>
        <p className="mt-1 text-sm text-slate-500">Every admin action, in order.</p>
      </div>
      <AdminAuditLogClient initialData={initialData} />
    </div>
  );
}
