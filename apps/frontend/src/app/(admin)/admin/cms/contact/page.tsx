import { backendFetch } from '@/lib/serverApi';
import { AdminContactMessagesClient } from '@/components/admin/AdminContactMessagesClient';

const EMPTY_PAGE = { items: [], total: 0, page: 1, limit: 20, pageCount: 1 };

export default async function AdminContactMessagesPage() {
  const res = await backendFetch('/admin/contact-messages?page=1&limit=20');
  const initialData = res.ok ? await res.json() : EMPTY_PAGE;

  return <AdminContactMessagesClient initialData={initialData} />;
}
