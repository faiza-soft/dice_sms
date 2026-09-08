import { backendFetch } from '@/lib/serverApi';
import { AdminFeaturesClient } from '@/components/admin/AdminFeaturesClient';

const EMPTY_PAGE = { items: [], total: 0, page: 1, limit: 20, pageCount: 1 };

export default async function AdminFeaturesPage() {
  const res = await backendFetch('/admin/features?page=1&limit=20');
  const initialData = res.ok ? await res.json() : EMPTY_PAGE;

  return <AdminFeaturesClient initialData={initialData} />;
}
