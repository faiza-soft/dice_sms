import { backendFetch } from '@/lib/serverApi';
import { AdminFeaturesClient } from '@/components/admin/AdminFeaturesClient';

const EMPTY_PAGE = { items: [], total: 0, page: 1, limit: 10, pageCount: 1 };

export default async function AdminFeaturesPage() {
  const res = await backendFetch('/admin/features?page=1&limit=10');
  const initialData = res.ok ? await res.json() : EMPTY_PAGE;

  return (
    <div className="flex h-full flex-col">
      <div className="mb-6 shrink-0">
        <h1 className="text-2xl font-bold text-slate-900">Features</h1>
        <p className="mt-1 text-sm text-slate-500">Manage the feature list shown on the public Features page.</p>
      </div>
      <AdminFeaturesClient initialData={initialData} />
    </div>
  );
}
