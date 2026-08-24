import { backendFetch } from '@/lib/serverApi';
import { AdminServicesClient } from '@/components/admin/AdminServicesClient';

export default async function AdminServicesPage() {
  const res = await backendFetch('/admin/services');
  const services = res.ok ? await res.json() : [];

  return (
    <div>
      <h1 className="text-xl font-semibold mb-6">Services & Pricing</h1>
      <AdminServicesClient initialServices={services} />
    </div>
  );
}
