import { backendFetch } from '@/lib/serverApi';
import { AdminCmsClient } from '@/components/admin/AdminCmsClient';

export default async function AdminCmsPage() {
  const res = await backendFetch('/admin/cms/banner');
  const banner = res.ok ? await res.json() : { message: '', isEnabled: false };

  return <AdminCmsClient initialBanner={banner} />;
}
