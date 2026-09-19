'use client';

import { TablePagination } from '../TablePagination';
import { SearchInput } from '../SearchInput';
import { LoadingOverlay } from '../LoadingOverlay';
import { DashboardPageHeader } from '../DashboardPageHeader';
import { usePaginatedList } from '@/hooks/usePaginatedList';
import { formatPrice } from '@/lib/format';
import { Paginated } from '@/lib/pagination';

interface AdminReferral {
  id: string;
  totalEarnedCents: number;
  createdAt: string;
  referrer: { email: string };
  referred: { email: string };
}

export function AdminReferralsClient({ initialData }: { initialData: Paginated<AdminReferral> }) {
  const {
    items: referrals,
    total,
    pageCount,
    page,
    setPage,
    limit,
    setLimit,
    searchInput,
    setSearchInput,
    submitSearch,
    clearSearch,
    loading,
  } = usePaginatedList<AdminReferral>('/api/admin/referrals', initialData);

  return (
    <div className="flex h-full flex-col">
      <DashboardPageHeader title="Referral Payouts" subtitle="Referral pairs and commission payouts, platform-wide." />

      <div className="mb-4 shrink-0">
        <SearchInput value={searchInput} onChange={setSearchInput} onSubmit={submitSearch} onClear={clearSearch} placeholder="Search by email..." />
      </div>

      <div className="flex h-full min-h-0 flex-1 flex-col rounded-2xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900">
        <p className="mb-3 shrink-0 text-xs text-slate-500 dark:text-slate-400">
          5% commission per charged rental, credited instantly to the referrer&apos;s balance — capped at $1,000
          lifetime per referral.
        </p>

        <p className="mb-1 shrink-0 text-xs text-slate-400 sm:hidden dark:text-slate-500">Swipe the table to see more →</p>
        <div className="relative min-h-0 flex-1 overflow-auto">
          {loading && <LoadingOverlay />}
          <table className="w-full min-w-[720px] text-sm">
            <thead className="sticky top-0 z-10 bg-white text-left text-xs uppercase tracking-wide text-slate-400 dark:bg-slate-900 dark:text-slate-500">
              <tr>
                <th className="pb-2 font-medium">Referrer</th>
                <th className="pb-2 font-medium">Referred User</th>
                <th className="pb-2 font-medium">Total Earned</th>
                <th className="pb-2 font-medium">Since</th>
              </tr>
            </thead>
            <tbody>
              {referrals.map((r) => (
                <tr key={r.id} className="border-t border-slate-100 dark:border-slate-800">
                  <td className="py-2 text-slate-900 dark:text-slate-100">{r.referrer.email}</td>
                  <td className="py-2 text-slate-600 dark:text-slate-400">{r.referred.email}</td>
                  <td className="py-2 font-medium text-emerald-600 dark:text-emerald-400">{formatPrice(r.totalEarnedCents)}</td>
                  {/* suppressHydrationWarning: renders in the viewer's own timezone, which the
                      server can't know ahead of time — corrects itself instantly on mount. */}
                  <td className="py-2 text-slate-500 dark:text-slate-400" suppressHydrationWarning>
                    {new Date(r.createdAt).toLocaleDateString()}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          {referrals.length === 0 && <p className="py-8 text-center text-sm text-slate-400 dark:text-slate-500">No referrals found.</p>}
        </div>

        <div className="mt-3 shrink-0">
          <TablePagination
            page={page}
            pageCount={pageCount}
            totalItems={total}
            onPageChange={setPage}
            pageSize={limit}
            onPageSizeChange={setLimit}
          />
        </div>
      </div>
    </div>
  );
}
