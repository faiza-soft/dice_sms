import { backendFetch } from '@/lib/serverApi';
import { AdminReferralsClient } from '@/components/admin/AdminReferralsClient';

const EMPTY_PAGE = { items: [], total: 0, page: 1, limit: 10, pageCount: 1 };

export default async function AdminReferralsPage() {
  const res = await backendFetch('/admin/referrals?page=1&limit=10');
  const initialData = res.ok ? await res.json() : EMPTY_PAGE;

  return (
    <div className="flex h-full flex-col">
      <div className="mb-6 shrink-0">
        <h1 className="text-2xl font-bold text-slate-900">Referral Payouts</h1>
        <p className="mt-1 text-sm text-slate-500">Referral pairs and commission payouts, platform-wide.</p>
      </div>
      <AdminReferralsClient initialData={initialData} />
    </div>
  );
}
