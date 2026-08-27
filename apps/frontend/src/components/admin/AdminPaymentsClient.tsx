'use client';

import { useMemo, useState } from 'react';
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

const PAGE_SIZE = 10;

export function AdminPaymentsClient({ transactions }: { transactions: AdminTransaction[] }) {
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return transactions;
    return transactions.filter(
      (tx) => tx.user.email.toLowerCase().includes(q) || tx.type.toLowerCase().includes(q),
    );
  }, [transactions, search]);

  const pageCount = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const safePage = Math.min(page, pageCount);
  const pageItems = filtered.slice((safePage - 1) * PAGE_SIZE, safePage * PAGE_SIZE);

  return (
    <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
      <div className="mb-4 flex items-center justify-between">
        <h2 className="text-sm font-semibold text-slate-900">Payments</h2>
        <div className="relative w-64">
          <SearchIcon className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" width={14} height={14} />
          <input
            type="text"
            placeholder="Search by email or type..."
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setPage(1);
            }}
            className="w-full rounded-lg border border-slate-200 bg-slate-50 py-1.5 pl-8 pr-3 text-xs text-slate-700 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-indigo-500/30"
          />
        </div>
      </div>

      <div className="overflow-x-auto">
        <table className="w-full text-sm">
          <thead className="text-left text-xs uppercase tracking-wide text-slate-400">
            <tr>
              <th className="pb-2 font-medium">User</th>
              <th className="pb-2 font-medium">Type</th>
              <th className="pb-2 font-medium">Amount</th>
              <th className="pb-2 font-medium">Balance After</th>
              <th className="pb-2 font-medium">Date</th>
            </tr>
          </thead>
          <tbody>
            {pageItems.map((tx) => (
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
        {pageItems.length === 0 && <p className="py-8 text-center text-sm text-slate-400">No transactions found.</p>}
      </div>

      <div className="mt-3">
        <TablePagination page={safePage} pageCount={pageCount} totalItems={filtered.length} onPageChange={setPage} />
      </div>
    </div>
  );
}
