import { backendFetch } from '@/lib/serverApi';
import { AdminServicesClient } from '@/components/admin/AdminServicesClient';

export default async function AdminServicesPage() {
  const res = await backendFetch('/admin/services');
  const services = res.ok ? await res.json() : [];

  return <AdminServicesClient initialServices={services} />;
}
