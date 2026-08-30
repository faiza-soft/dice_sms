import { backendFetch } from '@/lib/serverApi';
import { ReferralsClient, type ReferralsMe } from '@/components/ReferralsClient';

const EMPTY_HISTORY = { items: [], total: 0, page: 1, limit: 10, pageCount: 1, successfulReferrals: 0 };

export default async function ReferralsPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const sp = await searchParams;
  const page = Math.max(1, Number(sp.page) || 1);
  const limit = [10, 25, 50].includes(Number(sp.limit)) ? Number(sp.limit) : 10;
  const search = typeof sp.search === 'string' ? sp.search : '';

  const params = new URLSearchParams({ page: String(page), limit: String(limit) });
  if (search) params.set('search', search);

  const [meRes, historyRes] = await Promise.all([
    backendFetch('/auth/me'),
    backendFetch(`/auth/referrals?${params.toString()}`),
  ]);
  const me: ReferralsMe | null = meRes.ok ? await meRes.json() : null;
  const initialHistory = historyRes.ok ? await historyRes.json() : EMPTY_HISTORY;

  return <ReferralsClient initialMe={me} initialHistory={initialHistory} />;
}
