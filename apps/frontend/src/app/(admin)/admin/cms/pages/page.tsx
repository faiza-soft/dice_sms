import { backendFetch } from '@/lib/serverApi';
import { AdminPagesClient } from '@/components/admin/AdminPagesClient';
import { DashboardPageHeader } from '@/components/DashboardPageHeader';

export default async function AdminPagesPage() {
  const res = await backendFetch('/admin/pages');
  const pages = res.ok ? await res.json() : [];

  return (
    <div>
      <DashboardPageHeader title="Pages" subtitle="Edit static page content (Privacy Policy, Terms, and more)." />
      <AdminPagesClient initialPages={pages} />
    </div>
  );
}
