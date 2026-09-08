import { backendFetch } from '@/lib/serverApi';
import { AdminServicesClient } from '@/components/admin/AdminServicesClient';

const EMPTY_PAGE = { items: [], total: 0, page: 1, limit: 20, pageCount: 1 };

export default async function AdminServicesPage() {
  const res = await backendFetch('/admin/services?page=1&limit=20');
  const initialData = res.ok ? await res.json() : EMPTY_PAGE;

  return <AdminServicesClient initialData={initialData} />;
}
