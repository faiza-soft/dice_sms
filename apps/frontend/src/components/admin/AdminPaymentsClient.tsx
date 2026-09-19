'use client';

import { useState } from 'react';
import { UndoIcon } from '../icons';
import { TablePagination } from '../TablePagination';
import { SearchInput } from '../SearchInput';
import { LoadingOverlay } from '../LoadingOverlay';
import { DashboardPageHeader } from '../DashboardPageHeader';
import { useCurrentRole } from '@/hooks/useCurrentRole';
import { usePaginatedList } from '@/hooks/usePaginatedList';
import { formatPrice } from '@/lib/format';
import { mutate } from '@/lib/mutate';
import { Paginated } from '@/lib/pagination';

interface AdminTransaction {
  id: string;
  type: string;
  amountCents: number;
  balanceAfterCents: number;
  createdAt: string;
  user: { email: string };
  meta: { rentalId?: string } | null;
}

export function AdminPaymentsClient({ initialData }: { initialData: Paginated<AdminTransaction> }) {
  const role = useCurrentRole();
  const canMutate = role !== 'staff';
  const {
    items: transactions,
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
  } = usePaginatedList<AdminTransaction>('/api/admin/payments', initialData);
  const [refundingId, setRefundingId] = useState<string | null>(null);

  async function refund(rentalId: string) {
    setRefundingId(rentalId);
    try {
      await mutate(
        `/api/admin/payments/rentals/${rentalId}/refund`,
        { method: 'POST' },
        { loading: 'Processing refund…', success: 'Refunded.' },
      );
    } catch {
      return;
    } finally {
      setRefundingId(null);
    }
    fetchList({ silent: true });
  }

  return (
    <div className="flex h-full flex-col">
      <DashboardPageHeader title="Payments" subtitle="Every deposit and rental charge across all users." />

      <div className="mb-4 flex shrink-0 items-center gap-2">
        <SearchInput value={searchInput} onChange={setSearchInput} onSubmit={submitSearch} onClear={clearSearch} placeholder="Search by email..." />
        <a
          href={`/api/admin/payments/export?${new URLSearchParams(search ? { search } : {}).toString()}`}
          className="shrink-0 rounded-lg border border-slate-200 px-3.5 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
        >
          Export CSV
        </a>
      </div>

      <div className="flex h-full min-h-0 flex-1 flex-col rounded-2xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900">
        <p className="mb-1 shrink-0 text-xs text-slate-400 sm:hidden dark:text-slate-500">Swipe the table to see more →</p>
        <div className="relative min-h-0 flex-1 overflow-auto">
          {loading && <LoadingOverlay />}
          <table className="w-full min-w-[840px] text-sm">
            <thead className="sticky top-0 z-10 bg-white text-left text-xs uppercase tracking-wide text-slate-400 dark:bg-slate-900 dark:text-slate-500">
              <tr>
                <th className="pb-2 font-medium">User</th>
                <th className="pb-2 font-medium">Type</th>
                <th className="pb-2 font-medium">Amount</th>
                <th className="pb-2 font-medium">Balance After</th>
                <th className="pb-2 font-medium">Date</th>
                <th className="pb-2 font-medium" />
              </tr>
            </thead>
            <tbody>
              {transactions.map((tx) => (
                <tr key={tx.id} className="border-t border-slate-100 dark:border-slate-800">
                  <td className="py-2 text-slate-900 dark:text-slate-100">{tx.user.email}</td>
                  <td className="py-2 text-slate-600 dark:text-slate-400">{tx.type}</td>
                  <td
                    className={`py-2 font-medium ${
                      tx.amountCents >= 0 ? 'text-emerald-600 dark:text-emerald-400' : 'text-slate-900 dark:text-slate-100'
                    }`}
                  >
                    {formatPrice(tx.amountCents)}
                  </td>
                  <td className="py-2 text-slate-600 dark:text-slate-400">{formatPrice(tx.balanceAfterCents)}</td>
                  {/* suppressHydrationWarning: renders in the viewer's own timezone, which the
                      server can't know ahead of time — corrects itself instantly on mount. */}
                  <td className="py-2 text-slate-500 dark:text-slate-400" suppressHydrationWarning>
                    {new Date(tx.createdAt).toLocaleString()}
                  </td>
                  <td className="py-2 text-right">
                    {canMutate && tx.type === 'RENTAL_CHARGE' && tx.meta?.rentalId && (
                      <button
                        onClick={() => refund(tx.meta!.rentalId!)}
                        disabled={refundingId === tx.meta.rentalId}
                        title={refundingId === tx.meta.rentalId ? 'Refunding…' : 'Refund'}
                        aria-label="Refund"
                        className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-indigo-600 disabled:opacity-50 dark:text-slate-500 dark:hover:bg-slate-800 dark:hover:text-indigo-400"
                      >
                        <UndoIcon width={15} height={15} className={refundingId === tx.meta.rentalId ? 'animate-spin' : ''} />
                      </button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          {transactions.length === 0 && <p className="py-8 text-center text-sm text-slate-400 dark:text-slate-500">No transactions found.</p>}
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
