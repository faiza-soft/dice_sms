import { backendFetch } from '@/lib/serverApi';
import { AdminCmsClient } from '@/components/admin/AdminCmsClient';
import { DashboardPageHeader } from '@/components/DashboardPageHeader';

export default async function AdminCmsPage() {
  const res = await backendFetch('/admin/cms/banner');
  const banner = res.ok ? await res.json() : { message: '', isEnabled: false };

  return (
    <div>
      <DashboardPageHeader title="Announcement Banner" subtitle="The site-wide banner shown to every visitor." />
      <AdminCmsClient initialBanner={banner} />
    </div>
  );
}
