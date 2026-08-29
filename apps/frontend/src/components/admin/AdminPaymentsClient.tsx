'use client';

import { useEffect, useState } from 'react';
import { SearchIcon, UndoIcon, XIcon } from '../icons';
import { TablePagination } from '../TablePagination';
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

interface PaginatedTransactions {
  items: AdminTransaction[];
  total: number;
  page: number;
  limit: number;
  pageCount: number;
}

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
  const [loading, setLoading] = useState(false);
  const [refundError, setRefundError] = useState<string | null>(null);
  const [refundingId, setRefundingId] = useState<string | null>(null);

  async function fetchList() {
    const params = new URLSearchParams({ page: String(page), limit: String(limit) });
    if (search) params.set('search', search);
    setLoading(true);
    try {
      const res = await fetch(`/api/admin/payments?${params.toString()}`, { cache: 'no-store' });
      if (res.ok) {
        const data: PaginatedTransactions = await res.json();
        setTransactions(data.items);
        setTotal(data.total);
        setPageCount(data.pageCount);
      }
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    fetchList();
    // eslint-disable-next-line react-hooks/exhaustive-deps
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
    <div className="flex h-[calc(100vh-104px)] flex-col rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
      <div className="mb-4 flex shrink-0 items-center justify-between">
        <form onSubmit={handleSearchSubmit} className="flex items-center gap-2">
          <div className="relative w-64">
            <input
              type="text"
              placeholder="Search by email..."
              value={searchInput}
              onChange={(e) => setSearchInput(e.target.value)}
              className="w-full rounded-lg border border-slate-200 bg-slate-50 py-1.5 pl-3 pr-8 text-xs text-slate-700 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-indigo-500/30"
            />
            {searchInput && (
              <button
                type="button"
                onClick={handleClearSearch}
                aria-label="Clear search"
                className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700"
              >
                <XIcon width={14} height={14} />
              </button>
            )}
          </div>
          <button
            type="submit"
            className="flex items-center gap-1.5 rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
          >
            <SearchIcon width={14} height={14} /> Search
          </button>
        </form>
        <a
          href={`/api/admin/payments/export${search ? `?search=${encodeURIComponent(search)}` : ''}`}
          className="rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
        >
          Export CSV
        </a>
      </div>

      {refundError && <p className="mb-2 shrink-0 text-xs text-rose-600">{refundError}</p>}

      <div className="relative min-h-0 flex-1 overflow-auto">
        {loading && (
          <div className="absolute inset-0 z-20 flex items-center justify-center bg-white/60">
            <div className="h-6 w-6 animate-spin rounded-full border-2 border-slate-200 border-t-indigo-600" />
          </div>
        )}
        <table className="w-full text-sm">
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
                <td className="py-2 text-slate-500">{new Date(tx.createdAt).toLocaleString()}</td>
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
