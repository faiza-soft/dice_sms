'use client';

import { useEffect, useMemo, useState } from 'react';
import { SearchIcon } from './icons';
import { TablePagination } from './TablePagination';
import { CHARGED_STATUSES, formatPrice, type Rental } from '@/lib/dashboardFormat';
import { useRentalsPolling, useRentalsStore } from '@/stores/rentalsStore';

const PAGE_SIZE = 10;

interface ServiceStat {
  serviceName: string;
  count: number;
  chargedCount: number;
  totalCents: number;
  avgCents: number;
}

export function HistoryClient({ initialRentals }: { initialRentals: Rental[] }) {
  const rentals = useRentalsStore((s) => s.rentals);
  useRentalsPolling();

  useEffect(() => {
    useRentalsStore.getState().hydrate(initialRentals);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const [tab, setTab] = useState<'rentals' | 'stats'>('rentals');
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);

  const stats = useMemo<ServiceStat[]>(() => {
    const bySvc = new Map<string, ServiceStat>();
    for (const r of rentals) {
      const entry = bySvc.get(r.serviceName) ?? {
        serviceName: r.serviceName,
        count: 0,
        chargedCount: 0,
        totalCents: 0,
        avgCents: 0,
      };
      entry.count += 1;
      if (CHARGED_STATUSES.has(r.status)) {
        entry.chargedCount += 1;
        entry.totalCents += r.costCents;
      }
      bySvc.set(r.serviceName, entry);
    }
    return Array.from(bySvc.values())
      .map((s) => ({ ...s, avgCents: s.chargedCount > 0 ? Math.round(s.totalCents / s.chargedCount) : 0 }))
      .sort((a, b) => b.count - a.count);
  }, [rentals]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return rentals;
    return rentals.filter(
      (r) =>
        r.serviceName.toLowerCase().includes(q) ||
        r.phoneNumber.includes(q) ||
        r.status.toLowerCase().includes(q) ||
        (r.code ?? '').toLowerCase().includes(q),
    );
  }, [rentals, search]);

  const pageCount = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const safePage = Math.min(page, pageCount);
  const pageItems = filtered.slice((safePage - 1) * PAGE_SIZE, safePage * PAGE_SIZE);

  return (
    <div className="flex h-full flex-col rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
      <div className="mb-3 flex shrink-0 items-center justify-between">
        <div>
          <h2 className="text-sm font-semibold text-slate-900">Rental History</h2>
          <p className="text-xs text-slate-500">The last 50 rentals on this account.</p>
        </div>
        {tab === 'rentals' && (
          <div className="relative w-64">
            <SearchIcon className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" width={14} height={14} />
            <input
              type="text"
              placeholder="Search service, phone, code..."
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
              className="w-full rounded-lg border border-slate-200 bg-slate-50 py-1.5 pl-8 pr-3 text-xs text-slate-700 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-indigo-500/30"
            />
          </div>
        )}
      </div>

      <div className="mb-3 flex shrink-0 gap-4 border-b border-slate-200 text-sm">
        <button
          onClick={() => setTab('rentals')}
          className={tab === 'rentals' ? 'border-b-2 border-indigo-600 pb-2 font-medium text-slate-900' : 'pb-2 text-slate-500'}
        >
          Rentals
        </button>
        <button
          onClick={() => setTab('stats')}
          className={tab === 'stats' ? 'border-b-2 border-indigo-600 pb-2 font-medium text-slate-900' : 'pb-2 text-slate-500'}
        >
          Stats
        </button>
      </div>

      {tab === 'rentals' ? (
        <>
          <div className="min-h-0 flex-1 overflow-y-auto">
            <table className="w-full text-sm">
              <thead className="sticky top-0 bg-white text-left text-xs uppercase tracking-wide text-slate-400">
                <tr>
                  <th className="pb-2 font-medium">Service</th>
                  <th className="pb-2 font-medium">Phone</th>
                  <th className="pb-2 font-medium">Code</th>
                  <th className="pb-2 font-medium">Price</th>
                  <th className="pb-2 font-medium">Status</th>
                  <th className="pb-2 font-medium">Expires At</th>
                </tr>
              </thead>
              <tbody>
                {pageItems.map((r) => (
                  <tr key={r.id} className="border-t border-slate-100">
                    <td className="py-2 text-slate-900">{r.serviceName}</td>
                    <td className="py-2 text-slate-600">+{r.phoneNumber}</td>
                    <td className="py-2 text-slate-600">{r.code ?? '—'}</td>
                    <td className="py-2 text-slate-600">{formatPrice(r.costCents)}</td>
                    <td className="py-2 text-slate-600">{r.status}</td>
                    <td className="py-2 text-slate-500">{new Date(r.expiresAt).toLocaleString()}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            {pageItems.length === 0 && <p className="py-8 text-center text-sm text-slate-400">No rentals found.</p>}
          </div>

          <div className="mt-3 shrink-0">
            <TablePagination page={safePage} pageCount={pageCount} totalItems={filtered.length} onPageChange={setPage} />
          </div>
        </>
      ) : (
        <div className="min-h-0 flex-1 overflow-y-auto">
          <table className="w-full text-sm">
            <thead className="sticky top-0 bg-white text-left text-xs uppercase tracking-wide text-slate-400">
              <tr>
                <th className="pb-2 font-medium">Service</th>
                <th className="pb-2 font-medium">Count</th>
                <th className="pb-2 font-medium">Total</th>
                <th className="pb-2 font-medium">Average</th>
              </tr>
            </thead>
            <tbody>
              {stats.map((s) => (
                <tr key={s.serviceName} className="border-t border-slate-100">
                  <td className="py-2 text-slate-900">{s.serviceName}</td>
                  <td className="py-2 text-slate-600">{s.count}</td>
                  <td className="py-2 text-slate-600">{formatPrice(s.totalCents)}</td>
                  <td className="py-2 text-slate-600">{formatPrice(s.avgCents)}</td>
                </tr>
              ))}
            </tbody>
          </table>
          {stats.length === 0 && <p className="py-8 text-center text-sm text-slate-400">No rentals yet.</p>}
        </div>
      )}
    </div>
  );
}
