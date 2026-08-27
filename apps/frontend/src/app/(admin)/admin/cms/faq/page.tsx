import { backendFetch } from '@/lib/serverApi';
import { AdminFaqClient } from '@/components/admin/AdminFaqClient';

export default async function AdminFaqPage() {
  const res = await backendFetch('/admin/faq');
  const items = res.ok ? await res.json() : [];

  return <AdminFaqClient initialItems={items} />;
}
