import { backendFetch } from '@/lib/serverApi';
import { AdminProvidersClient } from '@/components/admin/AdminProvidersClient';

export default async function AdminProvidersPage() {
  const res = await backendFetch('/admin/providers');
  const providers = res.ok ? await res.json() : [];

  return (
    <div>
      <h1 className="text-xl font-semibold mb-6">Providers</h1>
      <AdminProvidersClient initialProviders={providers} />
    </div>
  );
}
