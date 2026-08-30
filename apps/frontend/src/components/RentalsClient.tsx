'use client';

import { useEffect, useRef, useState } from 'react';
import { usePathname, useRouter } from 'next/navigation';
import { ClockIcon, CopyIcon, EyeIcon, SearchIcon, XIcon } from './icons';
import { TablePagination } from './TablePagination';
import { RentalDetailModal } from './RentalDetailModal';
import { STATUS_DOT_STYLES, formatPrice, type Rental } from '@/lib/dashboardFormat';
import { countryFromPhoneNumber, COUNTRY_OPTIONS } from '@/lib/phoneCountry';
import { useRentalsPolling, useRentalsStore } from '@/stores/rentalsStore';
import { DEFAULT_PAGE_SIZE, DEFAULT_TAB_KEY, EMPTY_STATUS_COUNTS, STATUS_TABS, buildHistoryQuery, type StatusCounts } from '@/lib/rentalTabs';

interface PaginatedRentals {
  items: Rental[];
  total: number;
  page: number;
  limit: number;
  pageCount: number;
  statusCounts: StatusCounts;
}

export function RentalsClient({
  initialRentals,
  initialHistory,
  initialTabKey,
  initialSearch,
  initialCountry,
}: {
  initialRentals: Rental[];
  initialHistory: PaginatedRentals;
  /** Already resolved server-side from the URL — the client only ever needs to keep the URL in sync from here, never re-read it. */
  initialTabKey: string;
  initialSearch: string;
  initialCountry: string;
}) {
  useRentalsPolling();
  useEffect(() => {
    useRentalsStore.getState().hydrate(initialRentals);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const router = useRouter();
  const pathname = usePathname();

  const [statusTab, setStatusTab] = useState(initialTabKey);
  const [country, setCountry] = useState(initialCountry);
  const [history, setHistory] = useState<PaginatedRentals>(initialHistory);
  const [page, setPage] = useState(initialHistory.page);
  const [limit, setLimit] = useState(initialHistory.limit);
  const [searchInput, setSearchInput] = useState(initialSearch);
  const [search, setSearch] = useState(initialSearch);
  const [loading, setLoading] = useState(false);
  const [selected, setSelected] = useState<Rental | null>(null);
  const counts = history.statusCounts ?? EMPTY_STATUS_COUNTS;

  // The URL is the source of truth for tab/page/limit/search/country — every
  // state change below writes to it via history.replaceState (no new
  // browser history entry per filter click) so a reload or a shared link
  // lands on the exact same slice of real data the page.tsx server
  // component fetched.
  function syncUrl(next: { tab?: string; page?: number; limit?: number; search?: string; country?: string }) {
    const merged = {
      tab: next.tab ?? statusTab,
      page: next.page ?? page,
      limit: next.limit ?? limit,
      search: next.search ?? search,
      country: next.country ?? country,
    };
    const params = new URLSearchParams();
    if (merged.tab !== DEFAULT_TAB_KEY) params.set('tab', merged.tab);
    if (merged.page !== 1) params.set('page', String(merged.page));
    if (merged.limit !== DEFAULT_PAGE_SIZE) params.set('limit', String(merged.limit));
    if (merged.search) params.set('search', merged.search);
    if (merged.country) params.set('country', merged.country);
    const qs = params.toString();
    router.replace(qs ? `${pathname}?${qs}` : pathname, { scroll: false });
  }

  function refetch(overrides: { tab?: string; page?: number; limit?: number; search?: string; country?: string } = {}) {
    const query = buildHistoryQuery({
      tabKey: overrides.tab ?? statusTab,
      page: overrides.page ?? page,
      limit: overrides.limit ?? limit,
      search: overrides.search ?? search,
      country: overrides.country ?? country,
    });
    setLoading(true);
    return fetch(`/api/rentals/history?${query.toString()}`, { cache: 'no-store' })
      .then((res) => (res.ok ? res.json() : null))
      .then((data: PaginatedRentals | null) => {
        if (data) setHistory(data);
      })
      .finally(() => setLoading(false));
  }

  // The very first render's data already came from the server component
  // (matching the URL at load time) — skip the redundant duplicate fetch
  // that would otherwise fire on mount.
  const isFirstRun = useRef(true);
  useEffect(() => {
    if (isFirstRun.current) {
      isFirstRun.current = false;
      return;
    }
    refetch();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [page, limit, search, statusTab, country]);

  function handleTabClick(tabKey: string) {
    setStatusTab(tabKey);
    setPage(1);
    syncUrl({ tab: tabKey, page: 1 });
  }

  function handleCountryChange(value: string) {
    setCountry(value);
    setPage(1);
    syncUrl({ country: value, page: 1 });
  }

  function handlePageChange(nextPage: number) {
    setPage(nextPage);
    syncUrl({ page: nextPage });
  }

  function handlePageSizeChange(size: number) {
    setLimit(size);
    setPage(1);
    syncUrl({ limit: size, page: 1 });
  }

  function handleSearchSubmit(e: React.FormEvent) {
    e.preventDefault();
    setSearch(searchInput);
    setPage(1);
    syncUrl({ search: searchInput, page: 1 });
  }

  function handleClearSearch() {
    setSearchInput('');
    setSearch('');
    setPage(1);
    syncUrl({ search: '', page: 1 });
  }

  async function handleCancelRow(id: string) {
    await fetch(`/api/rentals/${id}/cancel`, { method: 'POST' });
    useRentalsStore.getState().refresh();
    refetch();
  }

  function handleRowChanged() {
    useRentalsStore.getState().refresh();
    refetch();
  }

  function handleCopy(value: string) {
    navigator.clipboard?.writeText(value).catch(() => {});
  }

  const TAB_COUNT: Record<string, number> = {
    all: counts.all,
    active: counts.active,
    waiting: counts.waiting,
    completed: counts.completed,
    failed: counts.failed,
  };

  return (
    <div className="flex h-full min-h-0 flex-1 flex-col rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
      <div className="mb-4 flex shrink-0 flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-1 border-b border-transparent text-sm">
          {STATUS_TABS.map((t) => (
            <button
              key={t.key}
              onClick={() => handleTabClick(t.key)}
              className={`flex items-center gap-1.5 rounded-lg px-3 py-2 font-medium transition-colors ${
                statusTab === t.key ? 'bg-indigo-50 text-indigo-600' : 'text-slate-500 hover:bg-slate-50 hover:text-slate-800'
              }`}
            >
              {t.label}
              <span
                className={`rounded-full px-1.5 py-0.5 text-xs ${
                  statusTab === t.key ? 'bg-indigo-100 text-indigo-600' : 'bg-slate-100 text-slate-500'
                }`}
              >
                {TAB_COUNT[t.key] ?? 0}
              </span>
            </button>
          ))}
        </div>

        <div className="flex items-center gap-2">
          <form onSubmit={handleSearchSubmit} className="relative w-52">
            <SearchIcon width={14} height={14} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              placeholder="Search phone or service"
              value={searchInput}
              onChange={(e) => setSearchInput(e.target.value)}
              className="w-full rounded-lg border border-slate-200 bg-slate-50 py-2 pl-8 pr-7 text-xs text-slate-700 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-indigo-500/30"
            />
            {searchInput && (
              <button
                type="button"
                onClick={handleClearSearch}
                aria-label="Clear search"
                className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700"
              >
                <XIcon width={13} height={13} />
              </button>
            )}
          </form>
          <select
            value={country}
            onChange={(e) => handleCountryChange(e.target.value)}
            className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700 focus:outline-none focus:ring-2 focus:ring-indigo-500/30"
          >
            <option value="">All Countries</option>
            {COUNTRY_OPTIONS.map((c) => (
              <option key={c.value} value={c.value}>
                {c.flag} {c.name}
              </option>
            ))}
          </select>
        </div>
      </div>

      <div className="relative min-h-0 flex-1 overflow-y-auto overflow-x-auto">
        {loading && (
          <div className="absolute inset-0 z-20 flex items-center justify-center bg-white/60">
            <div className="h-6 w-6 animate-spin rounded-full border-2 border-slate-200 border-t-indigo-600" />
          </div>
        )}
        <table className="w-full min-w-[1080px] text-sm">
          <thead className="sticky top-0 z-10 bg-white text-left text-xs uppercase tracking-wide text-slate-400">
            <tr>
              <th className="pb-2 font-medium">Service</th>
              <th className="pb-2 font-medium">Country</th>
              <th className="pb-2 font-medium">Phone Number</th>
              <th className="pb-2 font-medium">Status</th>
              <th className="pb-2 font-medium">SMS</th>
              <th className="pb-2 font-medium">Price</th>
              <th className="pb-2 font-medium">Time</th>
              <th className="pb-2 font-medium text-right">Action</th>
            </tr>
          </thead>
          <tbody>
            {history.items.map((r) => {
              const c = countryFromPhoneNumber(r.phoneNumber);
              const dot = STATUS_DOT_STYLES[r.status];
              const smsCount = r.smsCodes.length;
              return (
                <tr key={r.id} className="border-t border-slate-100">
                  <td className="py-3 font-medium text-slate-900">{r.serviceName}</td>
                  <td className="py-3 text-slate-600">
                    {c ? (
                      <span className="inline-flex items-center gap-1.5">
                        <span>{c.flag}</span> {c.name}
                      </span>
                    ) : (
                      '—'
                    )}
                  </td>
                  <td className="py-3 text-slate-600">
                    <span className="inline-flex items-center gap-1.5">
                      +{r.phoneNumber}
                      <button onClick={() => handleCopy(r.phoneNumber)} title="Copy" className="text-slate-400 hover:text-slate-700">
                        <CopyIcon width={13} height={13} />
                      </button>
                    </span>
                  </td>
                  <td className="py-3">
                    <span className={`inline-flex items-center gap-1.5 font-medium ${dot.text}`}>
                      <span className={`h-1.5 w-1.5 rounded-full ${dot.dot}`} />
                      {dot.label}
                    </span>
                  </td>
                  <td className="py-3">
                    {smsCount > 0 ? (
                      <span className="inline-flex items-center gap-1 text-emerald-600">✓ {smsCount} SMS</span>
                    ) : (
                      <span className="text-slate-400">0 SMS</span>
                    )}
                  </td>
                  <td className="py-3 font-medium text-slate-900">{formatPrice(r.costCents)}</td>
                  <td className="py-3 text-slate-500">
                    <span className="inline-flex items-center gap-1.5">
                      <ClockIcon width={13} height={13} className="text-amber-500" />
                      {/* suppressHydrationWarning: this renders in the viewer's own timezone,
                          which the server can't know ahead of time — SSR necessarily guesses
                          wrong for anyone not on the server's own TZ, so React's hydration
                          diff is expected here and corrects itself instantly on mount. */}
                      <span suppressHydrationWarning>
                        {new Date(r.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                      </span>
                    </span>
                  </td>
                  <td className="py-3 text-right">
                    <div className="flex justify-end gap-1.5">
                      <button
                        onClick={() => setSelected(r)}
                        className="flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs font-medium text-slate-600 hover:bg-slate-50"
                      >
                        <EyeIcon width={13} height={13} /> View
                      </button>
                      {r.status === 'WAITING' && (
                        <button
                          onClick={() => handleCancelRow(r.id)}
                          title="Cancel"
                          aria-label="Cancel rental"
                          className="rounded-lg p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                        >
                          <XIcon width={14} height={14} />
                        </button>
                      )}
                    </div>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
        {history.items.length === 0 && !loading && (
          <p className="py-8 text-center text-sm text-slate-400">No rentals found.</p>
        )}
      </div>

      <div className="mt-3 shrink-0">
        <TablePagination
          page={history.page}
          pageCount={history.pageCount}
          totalItems={history.total}
          onPageChange={handlePageChange}
          pageSize={limit}
          onPageSizeChange={handlePageSizeChange}
        />
      </div>

      {selected && <RentalDetailModal rental={selected} onClose={() => setSelected(null)} onChanged={handleRowChanged} />}
    </div>
  );
}
