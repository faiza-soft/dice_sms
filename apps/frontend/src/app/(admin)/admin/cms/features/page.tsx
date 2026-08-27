import { backendFetch } from '@/lib/serverApi';
import { AdminFeaturesClient } from '@/components/admin/AdminFeaturesClient';

export default async function AdminFeaturesPage() {
  const res = await backendFetch('/admin/features');
  const items = res.ok ? await res.json() : [];

  return <AdminFeaturesClient initialItems={items} />;
}
