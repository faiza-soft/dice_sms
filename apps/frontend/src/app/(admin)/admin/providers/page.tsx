import { backendFetch } from '@/lib/serverApi';
import { AdminProvidersClient } from '@/components/admin/AdminProvidersClient';

const EMPTY_PAGE = { items: [], total: 0, page: 1, limit: 10, pageCount: 1 };

export default async function AdminProvidersPage() {
  const res = await backendFetch('/admin/providers?page=1&limit=10');
  const initialData = res.ok ? await res.json() : EMPTY_PAGE;

  return (
    <div className="flex h-full flex-col">
      <div className="mb-6 shrink-0">
        <h1 className="text-2xl font-bold text-slate-900">Providers</h1>
        <p className="mt-1 text-sm text-slate-500">Wholesale SMS provider accounts and their live health.</p>
      </div>
      <AdminProvidersClient initialData={initialData} />
    </div>
  );
}
