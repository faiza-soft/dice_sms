import { backendFetch } from '@/lib/serverApi';
import { AdminManualDepositsClient } from '@/components/admin/AdminManualDepositsClient';

const EMPTY_PAGE = { items: [], total: 0, page: 1, limit: 20, pageCount: 1 };

export default async function AdminManualDepositsPage() {
  const [networksRes, depositsRes] = await Promise.all([
    backendFetch('/admin/manual-deposit-networks'),
    backendFetch('/admin/manual-deposits?status=PENDING&page=1&limit=20'),
  ]);
  const networks = networksRes.ok ? await networksRes.json() : [];
  const deposits = depositsRes.ok ? await depositsRes.json() : EMPTY_PAGE;

  return <AdminManualDepositsClient initialNetworks={networks} initialDeposits={deposits} />;
}
