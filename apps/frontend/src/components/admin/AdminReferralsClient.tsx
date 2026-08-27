'use client';

import { useMemo, useState } from 'react';
import { SearchIcon } from '../icons';
import { TablePagination } from '../TablePagination';
import { formatPrice } from '@/lib/format';

interface AdminReferral {
  id: string;
  totalEarnedCents: number;
  createdAt: string;
  referrer: { email: string };
  referred: { email: string };
}

const PAGE_SIZE = 10;

export function AdminReferralsClient({ referrals }: { referrals: AdminReferral[] }) {
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return referrals;
    return referrals.filter(
      (r) => r.referrer.email.toLowerCase().includes(q) || r.referred.email.toLowerCase().includes(q),
    );
  }, [referrals, search]);

  const pageCount = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const safePage = Math.min(page, pageCount);
  const pageItems = filtered.slice((safePage - 1) * PAGE_SIZE, safePage * PAGE_SIZE);

  return (
    <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
      <div className="mb-4 flex items-center justify-between">
        <div>
          <h2 className="text-sm font-semibold text-slate-900">Referral Payouts</h2>
          <p className="text-xs text-slate-500">
            5% commission per charged rental, credited instantly to the referrer&apos;s balance — capped at $1,000
            lifetime per referral.
          </p>
        </div>
        <div className="relative w-64">
          <SearchIcon className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" width={14} height={14} />
          <input
            type="text"
            placeholder="Search by email..."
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
              <th className="pb-2 font-medium">Referrer</th>
              <th className="pb-2 font-medium">Referred User</th>
              <th className="pb-2 font-medium">Total Earned</th>
              <th className="pb-2 font-medium">Since</th>
            </tr>
          </thead>
          <tbody>
            {pageItems.map((r) => (
              <tr key={r.id} className="border-t border-slate-100">
                <td className="py-2 text-slate-900">{r.referrer.email}</td>
                <td className="py-2 text-slate-600">{r.referred.email}</td>
                <td className="py-2 font-medium text-emerald-600">{formatPrice(r.totalEarnedCents)}</td>
                <td className="py-2 text-slate-500">{new Date(r.createdAt).toLocaleDateString()}</td>
              </tr>
            ))}
          </tbody>
        </table>
        {pageItems.length === 0 && <p className="py-8 text-center text-sm text-slate-400">No referrals yet.</p>}
      </div>

      <div className="mt-3">
        <TablePagination page={safePage} pageCount={pageCount} totalItems={filtered.length} onPageChange={setPage} />
      </div>
    </div>
  );
}
