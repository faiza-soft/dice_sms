'use client';

import { useEffect, useState } from 'react';
import { SearchIcon } from '../icons';
import { TablePagination } from '../TablePagination';
import { formatPrice } from '@/lib/format';

interface AdminTransaction {
  id: string;
  type: string;
  amountCents: number;
  balanceAfterCents: number;
  createdAt: string;
  user: { email: string };
}

interface PaginatedTransactions {
  items: AdminTransaction[];
  total: number;
  page: number;
  limit: number;
  pageCount: number;
}

export function AdminPaymentsClient({ initialData }: { initialData: PaginatedTransactions }) {
  const [transactions, setTransactions] = useState(initialData.items);
  const [total, setTotal] = useState(initialData.total);
  const [pageCount, setPageCount] = useState(initialData.pageCount);
  const [page, setPage] = useState(initialData.page);
  const [limit, setLimit] = useState(initialData.limit);
  const [searchInput, setSearchInput] = useState('');
  const [search, setSearch] = useState('');

  useEffect(() => {
    const t = setTimeout(() => {
      setSearch(searchInput);
      setPage(1);
    }, 300);
    return () => clearTimeout(t);
  }, [searchInput]);

  useEffect(() => {
    const params = new URLSearchParams({ page: String(page), limit: String(limit) });
    if (search) params.set('search', search);
    fetch(`/api/admin/payments?${params.toString()}`, { cache: 'no-store' })
      .then((res) => (res.ok ? res.json() : null))
      .then((data: PaginatedTransactions | null) => {
        if (!data) return;
        setTransactions(data.items);
        setTotal(data.total);
        setPageCount(data.pageCount);
      });
  }, [page, limit, search]);

  return (
    <div className="flex h-[calc(100vh-104px)] flex-col rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
      <div className="mb-4 flex shrink-0 items-center justify-between">
        <h2 className="text-sm font-semibold text-slate-900">Payments</h2>
        <div className="relative w-64">
          <SearchIcon className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" width={14} height={14} />
          <input
            type="text"
            placeholder="Search by email..."
            value={searchInput}
            onChange={(e) => setSearchInput(e.target.value)}
            className="w-full rounded-lg border border-slate-200 bg-slate-50 py-1.5 pl-8 pr-3 text-xs text-slate-700 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-indigo-500/30"
          />
        </div>
      </div>

      <div className="min-h-0 flex-1 overflow-auto">
        <table className="w-full text-sm">
          <thead className="sticky top-0 z-10 bg-white text-left text-xs uppercase tracking-wide text-slate-400">
            <tr>
              <th className="pb-2 font-medium">User</th>
              <th className="pb-2 font-medium">Type</th>
              <th className="pb-2 font-medium">Amount</th>
              <th className="pb-2 font-medium">Balance After</th>
              <th className="pb-2 font-medium">Date</th>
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
