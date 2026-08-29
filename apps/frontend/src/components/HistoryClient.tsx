'use client';

import { useEffect, useMemo, useState } from 'react';
import { SearchIcon, XIcon } from './icons';
import { TablePagination } from './TablePagination';
import { CHARGED_STATUSES, formatPrice, type Rental } from '@/lib/dashboardFormat';
import { useRentalsPolling, useRentalsStore } from '@/stores/rentalsStore';

interface ServiceStat {
  serviceName: string;
  count: number;
  chargedCount: number;
  totalCents: number;
  avgCents: number;
}

interface PaginatedRentals {
  items: Rental[];
  total: number;
  page: number;
  limit: number;
  pageCount: number;
}

export function HistoryClient({
  initialRentals,
  initialHistory,
}: {
  initialRentals: Rental[];
  initialHistory: PaginatedRentals;
}) {
  // Stats stays derived from the shared live-polling store (recent activity,
  // capped at 50) — a different concern from the Rentals table below, which
  // needs to page arbitrarily far back through real history and so fetches
  // its own paginated slice directly from the backend instead.
  const rentals = useRentalsStore((s) => s.rentals);
  useRentalsPolling();

  useEffect(() => {
    useRentalsStore.getState().hydrate(initialRentals);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const [tab, setTab] = useState<'rentals' | 'stats'>('rentals');

  const [history, setHistory] = useState<PaginatedRentals>(initialHistory);
  const [page, setPage] = useState(initialHistory.page);
  const [limit, setLimit] = useState(initialHistory.limit);
  const [searchInput, setSearchInput] = useState('');
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    const params = new URLSearchParams({ page: String(page), limit: String(limit) });
    if (search) params.set('search', search);
    setLoading(true);
    fetch(`/api/rentals/history?${params.toString()}`, { cache: 'no-store' })
      .then((res) => (res.ok ? res.json() : null))
      .then((data: PaginatedRentals | null) => {
        if (data) setHistory(data);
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

  return (
    <div className="flex h-full flex-col rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
      <div className="mb-3 flex shrink-0 items-center justify-between">
        <div>
          <h2 className="text-sm font-semibold text-slate-900">Rental History</h2>
          <p className="text-xs text-slate-500">Search across your full rental history.</p>
        </div>
        {tab === 'rentals' && (
          <form onSubmit={handleSearchSubmit} className="flex items-center gap-2">
            <div className="relative w-64">
              <input
                type="text"
                placeholder="Search service..."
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
          <div className="relative min-h-0 flex-1 overflow-y-auto">
            {loading && (
              <div className="absolute inset-0 z-20 flex items-center justify-center bg-white/60">
                <div className="h-6 w-6 animate-spin rounded-full border-2 border-slate-200 border-t-indigo-600" />
              </div>
            )}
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
                {history.items.map((r) => (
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
            {history.items.length === 0 && <p className="py-8 text-center text-sm text-slate-400">No rentals found.</p>}
          </div>

          <div className="mt-3 shrink-0">
            <TablePagination
              page={history.page}
              pageCount={history.pageCount}
              totalItems={history.total}
              onPageChange={setPage}
              pageSize={limit}
              onPageSizeChange={(size) => {
                setLimit(size);
                setPage(1);
              }}
            />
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
