import { backendFetch } from '@/lib/serverApi';
import { AdminSuggestionsClient } from '@/components/admin/AdminSuggestionsClient';

const EMPTY_PAGE = { items: [], total: 0, page: 1, limit: 20, pageCount: 1 };

export default async function AdminSuggestionsPage() {
  const res = await backendFetch('/admin/suggestions?page=1&limit=20');
  const initialData = res.ok ? await res.json() : EMPTY_PAGE;

  return <AdminSuggestionsClient initialData={initialData} />;
}
