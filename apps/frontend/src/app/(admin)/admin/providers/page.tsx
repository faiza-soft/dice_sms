import { backendFetch } from '@/lib/serverApi';
import { AdminProvidersClient } from '@/components/admin/AdminProvidersClient';

export default async function AdminProvidersPage() {
  const res = await backendFetch('/admin/providers');
  const providers = res.ok ? await res.json() : [];

  return <AdminProvidersClient initialProviders={providers} />;
}
