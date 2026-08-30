import { backendFetch } from '@/lib/serverApi';
import { AdminPagesClient } from '@/components/admin/AdminPagesClient';

export default async function AdminPagesPage() {
  const res = await backendFetch('/admin/pages');
  const pages = res.ok ? await res.json() : [];

  return (
    <div>
      <div className="mb-6">
        <h1 className="text-2xl font-bold text-slate-900">Pages</h1>
        <p className="mt-1 text-sm text-slate-500">Edit static page content (Privacy Policy, Terms, and more).</p>
      </div>
      <AdminPagesClient initialPages={pages} />
    </div>
  );
}
