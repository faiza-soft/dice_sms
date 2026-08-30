import { backendFetch } from '@/lib/serverApi';
import { AdminCmsClient } from '@/components/admin/AdminCmsClient';

export default async function AdminCmsPage() {
  const res = await backendFetch('/admin/cms/banner');
  const banner = res.ok ? await res.json() : { message: '', isEnabled: false };

  return (
    <div>
      <div className="mb-6">
        <h1 className="text-2xl font-bold text-slate-900">Announcement Banner</h1>
        <p className="mt-1 text-sm text-slate-500">The site-wide banner shown to every visitor.</p>
      </div>
      <AdminCmsClient initialBanner={banner} />
    </div>
  );
}
