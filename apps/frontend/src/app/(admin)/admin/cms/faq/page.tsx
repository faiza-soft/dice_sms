import { backendFetch } from '@/lib/serverApi';
import { AdminFaqClient } from '@/components/admin/AdminFaqClient';

const EMPTY_PAGE = { items: [], total: 0, page: 1, limit: 10, pageCount: 1 };

export default async function AdminFaqPage() {
  const res = await backendFetch('/admin/faq?page=1&limit=10');
  const initialData = res.ok ? await res.json() : EMPTY_PAGE;

  return <AdminFaqClient initialData={initialData} />;
}
