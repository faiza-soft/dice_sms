'use client';

import { useEffect, useState } from 'react';
import { TablePagination } from '../TablePagination';
import { SearchInput } from '../SearchInput';
import { LoadingOverlay } from '../LoadingOverlay';
import { DashboardPageHeader } from '../DashboardPageHeader';
import { formatPrice } from '@/lib/format';

interface AdminReferral {
  id: string;
  totalEarnedCents: number;
  createdAt: string;
  referrer: { email: string };
  referred: { email: string };
}

interface PaginatedReferrals {
  items: AdminReferral[];
  total: number;
  page: number;
  limit: number;
  pageCount: number;
}

export function AdminReferralsClient({ initialData }: { initialData: PaginatedReferrals }) {
  const [referrals, setReferrals] = useState(initialData.items);
  const [total, setTotal] = useState(initialData.total);
  const [pageCount, setPageCount] = useState(initialData.pageCount);
  const [page, setPage] = useState(initialData.page);
  const [limit, setLimit] = useState(initialData.limit);
  const [searchInput, setSearchInput] = useState('');
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    const params = new URLSearchParams({ page: String(page), limit: String(limit) });
    if (search) params.set('search', search);
    setLoading(true);
    fetch(`/api/admin/referrals?${params.toString()}`, { cache: 'no-store' })
      .then((res) => (res.ok ? res.json() : null))
      .then((data: PaginatedReferrals | null) => {
        if (!data) return;
        setReferrals(data.items);
        setTotal(data.total);
        setPageCount(data.pageCount);
      })
      .catch(() => {
        // transient network error — keep whatever was last on screen
      })
      .finally(() => setLoading(false));
  }, [page, limit, search]);

  function handleSearchSubmit(e: React.FormEvent) {
    e.preventDefault();
    setSearch(searchInput);
    setPage(1);
  }

  function handleClearSearch() {
    setSearchInput('');
    setSearch('');
    setPage(1);
  }

  return (
    <div className="flex h-full flex-col">
      <DashboardPageHeader title="Referral Payouts" subtitle="Referral pairs and commission payouts, platform-wide." />

      <div className="mb-4 shrink-0">
        <SearchInput value={searchInput} onChange={setSearchInput} onSubmit={handleSearchSubmit} onClear={handleClearSearch} placeholder="Search by email..." />
      </div>

      <div className="flex h-full min-h-0 flex-1 flex-col rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
        <p className="mb-3 shrink-0 text-xs text-slate-500">
          5% commission per charged rental, credited instantly to the referrer&apos;s balance — capped at $1,000
          lifetime per referral.
        </p>

        <div className="relative min-h-0 flex-1 overflow-auto">
          {loading && <LoadingOverlay />}
          <table className="w-full min-w-[720px] text-sm">
            <thead className="sticky top-0 z-10 bg-white text-left text-xs uppercase tracking-wide text-slate-400">
              <tr>
                <th className="pb-2 font-medium">Referrer</th>
                <th className="pb-2 font-medium">Referred User</th>
                <th className="pb-2 font-medium">Total Earned</th>
                <th className="pb-2 font-medium">Since</th>
              </tr>
            </thead>
            <tbody>
              {referrals.map((r) => (
                <tr key={r.id} className="border-t border-slate-100">
                  <td className="py-2 text-slate-900">{r.referrer.email}</td>
                  <td className="py-2 text-slate-600">{r.referred.email}</td>
                  <td className="py-2 font-medium text-emerald-600">{formatPrice(r.totalEarnedCents)}</td>
                  {/* suppressHydrationWarning: renders in the viewer's own timezone, which the
                      server can't know ahead of time — corrects itself instantly on mount. */}
                  <td className="py-2 text-slate-500" suppressHydrationWarning>
                    {new Date(r.createdAt).toLocaleDateString()}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          {referrals.length === 0 && <p className="py-8 text-center text-sm text-slate-400">No referrals found.</p>}
        </div>

        <div className="mt-3 shrink-0">
          <TablePagination
            page={page}
            pageCount={pageCount}
            totalItems={total}
            onPageChange={setPage}
            pageSize={limit}
            onPageSizeChange={(size) => {
              setLimit(size);
              setPage(1);
            }}
          />
        </div>
      </div>
    </div>
  );
}
