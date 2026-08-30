import { backendFetch } from '@/lib/serverApi';
import { AdminSuggestionsClient } from '@/components/admin/AdminSuggestionsClient';

const EMPTY_PAGE = { items: [], total: 0, page: 1, limit: 20, pageCount: 1 };

export default async function AdminSuggestionsPage() {
  const res = await backendFetch('/admin/suggestions?page=1&limit=20');
  const initialData = res.ok ? await res.json() : EMPTY_PAGE;

  return (
    <div className="flex h-full flex-col">
      <div className="mb-6 shrink-0">
        <h1 className="text-2xl font-bold text-slate-900">Service Suggestions</h1>
        <p className="mt-1 text-sm text-slate-500">Services users have requested that aren&apos;t live yet.</p>
      </div>
      <AdminSuggestionsClient initialData={initialData} />
    </div>
  );
}
