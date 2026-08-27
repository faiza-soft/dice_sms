import { backendFetch } from '@/lib/serverApi';
import { AdminReferralsClient } from '@/components/admin/AdminReferralsClient';

export default async function AdminReferralsPage() {
  const res = await backendFetch('/admin/referrals');
  const referrals = res.ok ? await res.json() : [];

  return <AdminReferralsClient referrals={referrals} />;
}
