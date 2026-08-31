'use client';

import { useEffect, useState } from 'react';
import { UndoIcon } from '../icons';
import { TablePagination } from '../TablePagination';
import { SearchInput } from '../SearchInput';
import { LoadingOverlay } from '../LoadingOverlay';
import { TabBar } from '../TabBar';
import { useCurrentRole } from '@/hooks/useCurrentRole';
import { formatPrice } from '@/lib/format';

interface AdminTransaction {
  id: string;
  type: string;
  amountCents: number;
  balanceAfterCents: number;
  createdAt: string;
  user: { email: string };
  meta: { rentalId?: string } | null;
}

interface StatusCounts {
  all: number;
  deposits: number;
  rentalCharges: number;
  refunds: number;
  referralCommissions: number;
  transfers: number;
  adjustments: number;
}

interface PaginatedTransactions {
  items: AdminTransaction[];
  total: number;
  page: number;
  limit: number;
  pageCount: number;
  statusCounts?: StatusCounts;
}

const EMPTY_COUNTS: StatusCounts = {
  all: 0,
  deposits: 0,
  rentalCharges: 0,
  refunds: 0,
  referralCommissions: 0,
  transfers: 0,
  adjustments: 0,
};
const TABS: { key: keyof StatusCounts | ''; label: string }[] = [
  { key: '', label: 'All' },
  { key: 'deposits', label: 'Deposits' },
  { key: 'rentalCharges', label: 'Rental Charges' },
  { key: 'refunds', label: 'Refunds' },
  { key: 'referralCommissions', label: 'Referral Commissions' },
  { key: 'transfers', label: 'Transfers' },
  { key: 'adjustments', label: 'Adjustments' },
];

export function AdminPaymentsClient({ initialData }: { initialData: PaginatedTransactions }) {
  const role = useCurrentRole();
  const canMutate = role !== 'staff';
  const [transactions, setTransactions] = useState(initialData.items);
  const [total, setTotal] = useState(initialData.total);
  const [pageCount, setPageCount] = useState(initialData.pageCount);
  const [page, setPage] = useState(initialData.page);
  const [limit, setLimit] = useState(initialData.limit);
  const [searchInput, setSearchInput] = useState('');
  const [search, setSearch] = useState('');
  const [statusTab, setStatusTab] = useState('');
  const [counts, setCounts] = useState<StatusCounts>(initialData.statusCounts ?? EMPTY_COUNTS);
  const [loading, setLoading] = useState(false);
  const [refundError, setRefundError] = useState<string | null>(null);
  const [refundingId, setRefundingId] = useState<string | null>(null);

  async function fetchList() {
    const params = new URLSearchParams({ page: String(page), limit: String(limit) });
    if (search) params.set('search', search);
    if (statusTab) params.set('status', statusTab);
    setLoading(true);
    try {
      const res = await fetch(`/api/admin/payments?${params.toString()}`, { cache: 'no-store' });
      if (res.ok) {
        const data: PaginatedTransactions = await res.json();
        setTransactions(data.items);
        setTotal(data.total);
        setPageCount(data.pageCount);
        if (data.statusCounts) setCounts(data.statusCounts);
      }
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    fetchList();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [page, limit, search, statusTab]);

  function handleTabChange(key: string) {
    setStatusTab(key);
    setPage(1);
  }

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

  async function refund(rentalId: string) {
    setRefundError(null);
    setRefundingId(rentalId);
    try {
      const res = await fetch(`/api/admin/payments/rentals/${rentalId}/refund`, { method: 'POST' });
      const data = await res.json();
      if (!res.ok) {
        setRefundError(data.message ?? 'Could not refund this rental.');
        return;
      }
      fetchList();
    } finally {
      setRefundingId(null);
    }
  }

  return (
    <div className="flex h-full min-h-0 flex-1 flex-col rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
      <div className="mb-4 flex shrink-0 flex-wrap items-center justify-between gap-3">
        <TabBar
          tabs={TABS.map((t) => ({ key: t.key, label: t.label, count: counts[t.key || 'all'] }))}
          active={statusTab}
          onChange={handleTabChange}
        />
        <div className="flex items-center gap-2">
          <SearchInput value={searchInput} onChange={setSearchInput} onSubmit={handleSearchSubmit} onClear={handleClearSearch} placeholder="Search by email..." />
          <a
            href={`/api/admin/payments/export?${new URLSearchParams({ ...(search ? { search } : {}), ...(statusTab ? { status: statusTab } : {}) }).toString()}`}
            className="shrink-0 rounded-lg border border-slate-200 px-3.5 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
          >
            Export CSV
          </a>
        </div>
      </div>

      {refundError && <p className="mb-2 shrink-0 text-xs text-rose-600">{refundError}</p>}

      <div className="relative min-h-0 flex-1 overflow-auto">
        {loading && <LoadingOverlay />}
        <table className="w-full min-w-[840px] text-sm">
          <thead className="sticky top-0 z-10 bg-white text-left text-xs uppercase tracking-wide text-slate-400">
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
              <tr key={tx.id} className="border-t border-slate-100">
                <td className="py-2 text-slate-900">{tx.user.email}</td>
                <td className="py-2 text-slate-600">{tx.type}</td>
                <td className={`py-2 font-medium ${tx.amountCents >= 0 ? 'text-emerald-600' : 'text-slate-900'}`}>
                  {formatPrice(tx.amountCents)}
                </td>
                <td className="py-2 text-slate-600">{formatPrice(tx.balanceAfterCents)}</td>
                {/* suppressHydrationWarning: renders in the viewer's own timezone, which the
                    server can't know ahead of time — corrects itself instantly on mount. */}
                <td className="py-2 text-slate-500" suppressHydrationWarning>
                  {new Date(tx.createdAt).toLocaleString()}
                </td>
                <td className="py-2 text-right">
                  {canMutate && tx.type === 'RENTAL_CHARGE' && tx.meta?.rentalId && (
                    <button
                      onClick={() => refund(tx.meta!.rentalId!)}
                      disabled={refundingId === tx.meta.rentalId}
                      title={refundingId === tx.meta.rentalId ? 'Refunding…' : 'Refund'}
                      aria-label="Refund"
                      className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-indigo-600 disabled:opacity-50"
                    >
                      <UndoIcon width={15} height={15} className={refundingId === tx.meta.rentalId ? 'animate-spin' : ''} />
                    </button>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        {transactions.length === 0 && <p className="py-8 text-center text-sm text-slate-400">No transactions found.</p>}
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
  );
}
