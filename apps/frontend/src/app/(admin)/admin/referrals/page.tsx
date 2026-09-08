import { backendFetch } from '@/lib/serverApi';
import { AdminReferralsClient } from '@/components/admin/AdminReferralsClient';

const EMPTY_PAGE = { items: [], total: 0, page: 1, limit: 10, pageCount: 1 };

export default async function AdminReferralsPage() {
  const res = await backendFetch('/admin/referrals?page=1&limit=10');
  const initialData = res.ok ? await res.json() : EMPTY_PAGE;

  return <AdminReferralsClient initialData={initialData} />;
}
