'use client';

import Link from 'next/link';
import { CheckIcon } from '../icons';
import { TablePagination } from '../TablePagination';
import { SearchInput } from '../SearchInput';
import { LoadingOverlay } from '../LoadingOverlay';
import { DashboardPageHeader } from '../DashboardPageHeader';
import { useCurrentRole } from '@/hooks/useCurrentRole';
import { usePaginatedList } from '@/hooks/usePaginatedList';
import { mutate } from '@/lib/mutate';
import { Paginated } from '@/lib/pagination';

interface FraudFlag {
  id: string;
  type: 'SHARED_SIGNUP_IP' | 'RENTAL_VELOCITY' | 'REFERRAL_VELOCITY';
  detail: string;
  status: 'OPEN' | 'DISMISSED';
  createdAt: string;
  user: { email: string; isBanned: boolean } | null;
}

const TYPE_LABELS: Record<FraudFlag['type'], string> = {
  SHARED_SIGNUP_IP: 'Shared signup IP',
  RENTAL_VELOCITY: 'Rental velocity',
  REFERRAL_VELOCITY: 'Referral velocity',
};

const STATUS_STYLES: Record<FraudFlag['status'], string> = {
  OPEN: 'bg-amber-50 text-amber-600 dark:bg-amber-500/10 dark:text-amber-400',
  DISMISSED: 'bg-slate-100 text-slate-500 dark:bg-slate-800 dark:text-slate-400',
};

/**
 * Real content for what was a pure AdminEmptyState placeholder — backed by
 * FraudDetectionCron (runs hourly, flags only, never auto-bans). "Review
 * in Users" links out to the existing ban/adjust flow rather than
 * duplicating it here.
 */
export function AdminFraudClient({ initialData }: { initialData: Paginated<FraudFlag> }) {
  const role = useCurrentRole();
  const canMutate = role !== 'staff';
  const {
    items: flags,
    total,
    pageCount,
    page,
    setPage,
    limit,
    setLimit,
    search,
    searchInput,
    setSearchInput,
    submitSearch,
    clearSearch,
    loading,
    refetch: fetchList,
  } = usePaginatedList<FraudFlag>('/api/admin/fraud', initialData);

  async function dismiss(id: string) {
    try {
      await mutate(
        `/api/admin/fraud/${id}`,
        {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ status: 'DISMISSED' }),
        },
        { loading: 'Dismissing…', success: 'Dismissed.' },
      );
    } catch {
      return;
    }
    fetchList({ silent: true });
  }

  return (
    <div className="flex h-full flex-col">
      <DashboardPageHeader
        title="Fraud & Risk"
        subtitle="Automated signals for admin review — shared signup IPs, unusual rental velocity, and referral rings, checked hourly. Flag only, never auto-acted-on."
      />

      <div className="mb-4 shrink-0">
        <SearchInput value={searchInput} onChange={setSearchInput} onSubmit={submitSearch} onClear={clearSearch} placeholder="Search by email..." />
      </div>

      <div className="flex h-full min-h-0 flex-1 flex-col rounded-2xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900">
        <p className="mb-1 shrink-0 text-xs text-slate-400 sm:hidden dark:text-slate-500">Swipe the table to see more →</p>
        <div className="relative min-h-0 flex-1 overflow-auto">
          {loading && <LoadingOverlay />}
          <table className="w-full min-w-[840px] text-sm">
            <thead className="sticky top-0 z-10 bg-white text-left text-xs uppercase tracking-wide text-slate-400 dark:bg-slate-900 dark:text-slate-500">
              <tr>
                <th className="pb-2 font-medium">Pattern</th>
                <th className="pb-2 font-medium">User</th>
                <th className="pb-2 font-medium">Detail</th>
                <th className="pb-2 font-medium">Status</th>
                <th className="pb-2 font-medium">Flagged</th>
                <th className="pb-2 font-medium" />
              </tr>
            </thead>
            <tbody>
              {flags.map((f) => (
                <tr key={f.id} className="border-t border-slate-100 align-top dark:border-slate-800">
                  <td className="py-2 font-medium text-slate-900 dark:text-slate-100">{TYPE_LABELS[f.type]}</td>
                  <td className="py-2 text-slate-600 dark:text-slate-400">
                    {f.user?.email ?? '—'}
                    {f.user?.isBanned && (
                      <span className="ml-1.5 rounded-full bg-rose-50 px-1.5 py-0.5 text-[10px] font-medium text-rose-600 dark:bg-rose-500/10 dark:text-rose-400">Banned</span>
                    )}
                  </td>
                  <td className="py-2 max-w-sm text-slate-600 dark:text-slate-400">{f.detail}</td>
                  <td className="py-2">
                    <span className={`rounded-full px-2 py-0.5 text-xs font-medium ${STATUS_STYLES[f.status]}`}>{f.status}</span>
                  </td>
                  {/* suppressHydrationWarning: renders in the viewer's own timezone, which the
                      server can't know ahead of time — corrects itself instantly on mount. */}
                  <td className="py-2 text-slate-500 dark:text-slate-400" suppressHydrationWarning>
                    {new Date(f.createdAt).toLocaleDateString()}
                  </td>
                  <td className="py-2 text-right whitespace-nowrap">
                    <span className="inline-flex items-center gap-1">
                      <Link
                        href="/admin/users"
                        className="rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs font-medium text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-400 dark:hover:bg-slate-800"
                      >
                        Review in Users
                      </Link>
                      {f.status === 'OPEN' && canMutate && (
                        <button
                          onClick={() => dismiss(f.id)}
                          title="Dismiss"
                          aria-label="Dismiss"
                          className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-emerald-600 dark:text-slate-500 dark:hover:bg-slate-800 dark:hover:text-emerald-400"
                        >
                          <CheckIcon width={15} height={15} />
                        </button>
                      )}
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          {flags.length === 0 && (
            <p className="py-8 text-center text-sm text-slate-400 dark:text-slate-500">
              {search === '' ? 'No fraud signals found — checked hourly.' : 'No flags match this filter.'}
            </p>
          )}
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
