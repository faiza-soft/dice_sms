'use client';

import { useEffect, useRef, useState } from 'react';
import { usePathname, useRouter } from 'next/navigation';
import { CheckIcon, ClockIcon, CopyIcon, EyeIcon, RefreshIcon, XIcon } from './icons';
import { TablePagination } from './TablePagination';
import { RentalDetailModal } from './RentalDetailModal';
import { SearchInput } from './SearchInput';
import { LoadingOverlay } from './LoadingOverlay';
import { CountrySelect } from './CountrySelect';
import { ToggleSwitch } from './ToggleSwitch';
import { STATUS_DOT_STYLES, formatPrice, type Rental } from '@/lib/dashboardFormat';
import { countryFromPhoneNumber } from '@/lib/phoneCountry';
import { useRentalsPolling, useRentalsStore } from '@/stores/rentalsStore';
import { DEFAULT_PAGE_SIZE, DEFAULT_TAB_KEY, TERM_TABS, buildHistoryQuery } from '@/lib/rentalTabs';
import type { Paginated } from '@/lib/pagination';
import { mutate } from '@/lib/mutate';

type PaginatedRentals = Paginated<Rental>;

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
    useRentalsStore.getState().hydrate({ rentals: initialRentals });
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
  const [renewingId, setRenewingId] = useState<string | null>(null);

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

  // Bumped on every refetch call; a response only gets applied if it's
  // still the most recent one requested — without this, rapid pagination/
  // filter clicks could let an earlier, slower response land after a
  // later, faster one and silently overwrite the newer table data.
  const requestIdRef = useRef(0);

  function refetch(
    overrides: { tab?: string; page?: number; limit?: number; search?: string; country?: string } = {},
    opts: { silent?: boolean } = {},
  ) {
    const requestId = ++requestIdRef.current;
    const query = buildHistoryQuery({
      tabKey: overrides.tab ?? statusTab,
      page: overrides.page ?? page,
      limit: overrides.limit ?? limit,
      search: overrides.search ?? search,
      country: overrides.country ?? country,
    });
    if (!opts.silent) setLoading(true);
    return fetch(`/api/rentals/history?${query.toString()}`, { cache: 'no-store' })
      .then((res) => (res.ok ? res.json() : null))
      .then((data: PaginatedRentals | null) => {
        if (data && requestIdRef.current === requestId) setHistory(data);
      })
      .finally(() => {
        if (!opts.silent && requestIdRef.current === requestId) setLoading(false);
      });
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

  // This table (not useRentalsStore's own `rentals`, used elsewhere for the
  // sidebar badge/dashboard stats) is what actually renders here, but
  // nothing used to keep it in sync — renting a new number, or a code
  // arriving on an existing one, never updated this page's own `history`
  // until a filter change or a manual reload, directly contradicting the
  // "in real-time" promise in the heading above. A plain interval, same
  // 3s cadence as useRentalsPolling()'s own — `silent: true` so this
  // background sync never flashes the loading overlay the way a
  // user-initiated filter change should.
  //
  // refetch is a plain function redefined every render, so a mount-only
  // effect that captured it directly would forever call the render-1
  // closure — every poll tick would keep re-fetching the *original*
  // tab/page/search/country no matter how many times the user changed
  // them since. refetchRef always holds the latest closure (updated every
  // render, no deps array of its own) while the interval itself still
  // only starts once, so filter changes don't restart the 3s cadence.
  const refetchRef = useRef(refetch);
  useEffect(() => {
    refetchRef.current = refetch;
  });
  useEffect(() => {
    const interval = setInterval(() => {
      refetchRef.current({}, { silent: true });
    }, 3000);
    return () => clearInterval(interval);
  }, []);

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
    // mutate() throws (after toasting the failure) on a non-ok response or a
    // network error — previously a bare fetch() with no res.ok check meant
    // the row list refreshed as if the cancel succeeded even when the
    // backend rejected it (e.g. a code arrived moments before the click).
    try {
      await mutate(`/api/rentals/${id}/cancel`, { method: 'POST' });
    } catch {
      return;
    }
    useRentalsStore.getState().refresh();
    refetch();
  }

  async function handleToggleAutoRenew(id: string, enabled: boolean) {
    try {
      await mutate(`/api/rentals/${id}/auto-renew`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ enabled }),
      });
    } catch {
      return;
    }
    useRentalsStore.getState().refresh();
    refetch();
  }

  function handleRowChanged() {
    useRentalsStore.getState().refresh();
    refetch();
  }

  async function handleRenew(r: Rental) {
    setRenewingId(r.id);
    try {
      await mutate(
        '/api/rentals',
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ serviceCode: r.serviceCode, ...(r.isLtr && { isLtr: true }) }),
        },
        { loading: `Renewing ${r.serviceName}…`, success: 'New number rented.' },
      );
    } catch {
      return;
    } finally {
      setRenewingId(null);
    }
    useRentalsStore.getState().refresh();
    refetch();
  }

  const [copiedId, setCopiedId] = useState<string | null>(null);

  function handleCopy(id: string, value: string) {
    navigator.clipboard
      ?.writeText(value)
      .then(() => {
        setCopiedId(id);
        setTimeout(() => setCopiedId((current) => (current === id ? null : current)), 1500);
      })
      .catch(() => {});
  }

  return (
    <div className="flex h-full min-h-0 flex-1 flex-col rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
      <div className="mb-4 flex shrink-0 flex-wrap items-start justify-between gap-3">
        <div>
          {/* Plain text + "/" separator, not the pill-style TabBar used for
              multi-option filters elsewhere — a two-way switch reads
              cleaner this way, and it's what the reference actually showed. */}
          <div className="flex items-center gap-2 text-sm">
            {TERM_TABS.map((t, i) => (
              <span key={t.key} className="flex items-center gap-2">
                {i > 0 && <span className="text-slate-300">/</span>}
                <button
                  type="button"
                  onClick={() => handleTabClick(t.key)}
                  className={
                    statusTab === t.key
                      ? 'font-semibold text-slate-900'
                      : 'text-slate-400 hover:text-slate-600'
                  }
                >
                  {t.label}
                </button>
              </span>
            ))}
          </div>
          <p className="mt-1 pl-1 text-xs text-slate-400">Time is in UTC time zone</p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <SearchInput
            value={searchInput}
            onChange={setSearchInput}
            onSubmit={handleSearchSubmit}
            onClear={handleClearSearch}
            placeholder="Search phone or service"
            className="w-52 min-w-0 flex-1"
          />
          <div className="shrink-0">
            <CountrySelect value={country} onChange={handleCountryChange} />
          </div>
        </div>
      </div>

      <div className="relative min-h-0 flex-1 overflow-y-auto overflow-x-auto">
        {loading && <LoadingOverlay />}
        <table className="w-full min-w-[1200px] text-sm">
          <thead className="sticky top-0 z-10 bg-white text-left text-xs uppercase tracking-wide text-slate-400">
            <tr>
              <th className="pb-2 font-medium">Service</th>
              <th className="pb-2 font-medium">Country</th>
              <th className="pb-2 font-medium">Phone Number</th>
              <th className="pb-2 font-medium">Status</th>
              <th className="pb-2 font-medium">SMS Received</th>
              <th className="pb-2 font-medium">Price</th>
              <th className="pb-2 font-medium">Time</th>
              <th className="pb-2 font-medium">Message</th>
              <th className="pb-2 font-medium text-right">Action</th>
            </tr>
          </thead>
          <tbody>
            {history.items.map((r) => {
              const c = countryFromPhoneNumber(r.phoneNumber);
              const dot = STATUS_DOT_STYLES[r.status];
              const lastCode = r.smsCodes.at(-1) ?? null;
              return (
                <tr key={r.id} className="border-t border-slate-100">
                  <td className="py-3 font-medium text-slate-900">
                    <span className="inline-flex items-center gap-1.5">
                      {r.serviceName}
                      {r.isLtr && (
                        <span className="rounded-full bg-indigo-50 px-1.5 py-0.5 text-[10px] font-semibold text-indigo-600">LTR</span>
                      )}
                    </span>
                  </td>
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
                      <button
                        onClick={() => handleCopy(r.id, r.phoneNumber)}
                        title={copiedId === r.id ? 'Copied' : 'Copy'}
                        className={copiedId === r.id ? 'text-emerald-600' : 'text-slate-400 hover:text-slate-700'}
                      >
                        {copiedId === r.id ? <CheckIcon width={13} height={13} /> : <CopyIcon width={13} height={13} />}
                      </button>
                    </span>
                  </td>
                  <td className="py-3">
                    <span className={`inline-flex items-center gap-1.5 font-medium ${dot.text}`}>
                      <span className={`h-1.5 w-1.5 rounded-full ${dot.dot}`} />
                      {dot.label}
                    </span>
                  </td>
                  <td className="py-3 text-slate-600">
                    {lastCode ? (
                      <span className="inline-flex items-center gap-1.5 text-emerald-600">
                        <CheckIcon width={13} height={13} /> {lastCode.code}
                        <button
                          onClick={() => handleCopy(`code-${r.id}`, lastCode.code)}
                          title={copiedId === `code-${r.id}` ? 'Copied' : 'Copy'}
                          className={copiedId === `code-${r.id}` ? 'text-emerald-600' : 'text-slate-400 hover:text-slate-700'}
                        >
                          {copiedId === `code-${r.id}` ? <CheckIcon width={13} height={13} /> : <CopyIcon width={13} height={13} />}
                        </button>
                      </span>
                    ) : (
                      <span className="text-slate-400">{r.status === 'WAITING' ? 'Waiting…' : '—'}</span>
                    )}
                  </td>
                  <td className="py-3 font-medium text-slate-900">{formatPrice(r.costCents)}</td>
                  <td className="py-3 text-slate-500">
                    <span className="inline-flex items-center gap-1.5">
                      <ClockIcon width={13} height={13} className="text-amber-500" />
                      {/* UTC, matching the "Time is in UTC time zone" note above the
                          table — deterministic across server and client, so unlike
                          viewer-local time this needs no hydration workaround. */}
                      {new Date(r.createdAt).toLocaleTimeString('en-GB', {
                        hour: '2-digit',
                        minute: '2-digit',
                        timeZone: 'UTC',
                      })}
                    </span>
                  </td>
                  <td className="max-w-[200px] truncate py-3 text-slate-500" title={lastCode?.fullText ?? undefined}>
                    {lastCode?.fullText ?? '—'}
                  </td>
                  <td className="py-3 text-right">
                    <div className="flex justify-end gap-1.5">
                      <button
                        onClick={() => setSelected(r)}
                        className="flex items-center gap-1 rounded-lg bg-indigo-50 px-2.5 py-1.5 text-xs font-medium text-indigo-600 hover:bg-indigo-100"
                      >
                        <EyeIcon width={13} height={13} /> View
                      </button>
                      {r.isLtr && r.status === 'WAITING' && (
                        <ToggleSwitch
                          checked={r.autoRenew}
                          onChange={() => handleToggleAutoRenew(r.id, !r.autoRenew)}
                          label={r.autoRenew ? 'Turn off auto-renew' : 'Turn on auto-renew'}
                        />
                      )}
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
                      <button
                        onClick={() => handleRenew(r)}
                        disabled={renewingId === r.id}
                        className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-2.5 py-1.5 text-xs font-medium text-white hover:bg-indigo-500 disabled:opacity-50"
                      >
                        <RefreshIcon width={13} height={13} /> {renewingId === r.id ? 'Renewing…' : 'Renew'}
                      </button>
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
