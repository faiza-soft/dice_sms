import { backendFetch } from '@/lib/serverApi';
import { AdminServicesClient } from '@/components/admin/AdminServicesClient';

const EMPTY_PAGE = { items: [], total: 0, page: 1, limit: 10, pageCount: 1 };

export default async function AdminServicesPage() {
  const res = await backendFetch('/admin/services?page=1&limit=10');
  const initialData = res.ok ? await res.json() : EMPTY_PAGE;

  return (
    <div className="flex h-full flex-col">
      <div className="mb-6 shrink-0">
        <h1 className="text-2xl font-bold text-slate-900">Services & Pricing</h1>
        <p className="mt-1 text-sm text-slate-500">Manage every service DiceSMS resells, its retail price, and provider mapping.</p>
      </div>
      <AdminServicesClient initialData={initialData} />
    </div>
  );
}
