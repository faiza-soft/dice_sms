'use client';

import { useEffect, useRef, useState } from 'react';
import { usePathname, useRouter } from 'next/navigation';
import { CheckIcon, ClockIcon, CopyIcon, MessageSquareIcon, RefreshIcon, XIcon } from './icons';
import { ProviderCodeBadge } from './ProviderCodeBadge';
import { TablePagination } from './TablePagination';
import { SearchInput } from './SearchInput';
import { LoadingOverlay } from './LoadingOverlay';
import { CountrySelect } from './CountrySelect';
import { ToggleSwitch } from './ToggleSwitch';
import { STATUS_DOT_STYLES, formatDurationSeconds, formatPrice, type Rental } from '@/lib/dashboardFormat';
import { countryFromPhoneNumber, formatPhoneDisplay } from '@/lib/phoneCountry';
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
  const [renewingId, setRenewingId] = useState<string | null>(null);
  const [resendingId, setResendingId] = useState<string | null>(null);
  // Drives the Timer column's live WAITING countdown independently of the
  // 3s data-poll cadence below — that poll only re-renders when its fetch
  // actually resolves, so a Timer reading Date.now() off of it alone ticks
  // in coarse, uneven 3s jumps (or appears fully frozen between polls)
  // instead of a real per-second stopwatch.
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const tick = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(tick);
  }, []);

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
    const effectivePage = overrides.page ?? page;
    return fetch(`/api/rentals/history?${query.toString()}`, { cache: 'no-store' })
      .then((res) => (res.ok ? res.json() : null))
      .then((data: PaginatedRentals | null) => {
        if (!data || requestIdRef.current !== requestId) return;
        // ADR-006: the page we're on came back empty (e.g. the last active
        // rental on it was just cancelled) but earlier pages still have
        // something — step back one page instead of leaving the table
        // stuck showing nothing. setPage + syncUrl trigger the effect
        // below to refetch at the corrected page, same mechanism a normal
        // pagination click uses; if that page is also empty the check
        // runs again on its own response, terminating at page 1.
        if (data.items.length === 0 && effectivePage > 1) {
          const correctedPage = effectivePage - 1;
          setPage(correctedPage);
          syncUrl({ page: correctedPage });
          return;
        }
        setHistory(data);
      })
      .catch(() => {
        // transient network error — keep whatever was last on screen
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
      await mutate(
        `/api/rentals/${id}/cancel`,
        { method: 'POST' },
        { loading: 'Cancelling…', success: 'Rental cancelled.' },
      );
    } catch {
      return;
    }
    useRentalsStore.getState().refresh();
    refetch();
  }

  async function handleResend(id: string) {
    setResendingId(id);
    try {
      await mutate(
        `/api/rentals/${id}/resend`,
        { method: 'POST' },
        { loading: 'Requesting another code…', success: 'Charged — listening for another code.' },
      );
    } catch {
      return;
    } finally {
      setResendingId(null);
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
    <div className="flex h-full min-h-0 flex-1 flex-col rounded-2xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900">
      <div className="mb-4 flex shrink-0 flex-wrap items-start justify-between gap-3">
        <div>
          {/* Plain text + "/" separator, not the pill-style TabBar used for
              multi-option filters elsewhere — a two-way switch reads
              cleaner this way, and it's what the reference actually showed. */}
          <div className="flex items-center gap-2 text-sm">
            {TERM_TABS.map((t, i) => (
              <span key={t.key} className="flex items-center gap-2">
                {i > 0 && <span className="text-slate-300 dark:text-slate-600">/</span>}
                <button
                  type="button"
                  onClick={() => handleTabClick(t.key)}
                  className={
                    statusTab === t.key
                      ? 'font-semibold text-slate-900 dark:text-slate-100'
                      : 'text-slate-400 hover:text-slate-600 dark:text-slate-500 dark:hover:text-slate-300'
                  }
                >
                  {t.label}
                </button>
              </span>
            ))}
          </div>
          <p className="mt-1 pl-1 text-xs text-slate-400 dark:text-slate-500">Time is in UTC time zone</p>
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

      {/* The table below is always wider than a phone screen (table-fixed,
          min-w-[1350px]) and scrolls horizontally inside its own wrapper —
          with no visible scrollbar on touch devices, nothing else on
          screen hints that more columns exist off to the right. */}
      <p className="mb-1 shrink-0 text-xs text-slate-400 sm:hidden dark:text-slate-500">Swipe the table to see more →</p>
      <div className="relative min-h-0 flex-1 overflow-y-auto overflow-x-auto">
        {loading && <LoadingOverlay />}
        {/* table-fixed + an explicit width per column — otherwise the browser's
            default auto layout recomputes every column's width from its
            content on every render, and Timer/Time Left's text length
            changes every second (poll tick), which visibly shrinks/jitters
            every OTHER column in lockstep as the ticking cells resize. */}
        <table className="w-full min-w-[1350px] table-fixed text-sm">
          <thead className="sticky top-0 z-10 bg-white text-left text-xs uppercase tracking-wide text-slate-400 dark:bg-slate-900 dark:text-slate-500">
            <tr>
              <th className="w-[130px] pb-2 font-medium">Service</th>
              <th className="w-[130px] pb-2 font-medium">Country</th>
              <th className="w-[150px] pb-2 font-medium">Phone Number</th>
              <th className="w-[100px] pb-2 font-medium">Status</th>
              <th className="w-[140px] pb-2 font-medium">SMS Received</th>
              <th className="w-[90px] pb-2 font-medium">Price</th>
              <th className="w-[130px] pb-2 font-medium">Time</th>
              <th className="w-[120px] pb-2 font-medium">Timer</th>
              <th className="w-[180px] pb-2 font-medium">Message</th>
              <th className="w-[160px] pb-2 font-medium text-right">Action</th>
            </tr>
          </thead>
          <tbody>
            {history.items.map((r) => {
              const c = countryFromPhoneNumber(r.phoneNumber);
              const dot = STATUS_DOT_STYLES[r.status];
              const lastCode = r.smsCodes.at(-1) ?? null;
              return (
                <tr key={r.id} className="border-t border-slate-100 dark:border-slate-800">
                  <td className="py-3 font-medium text-slate-900 dark:text-slate-100">
                    <span className="inline-flex items-center gap-1.5">
                      {r.serviceName}
                      <ProviderCodeBadge code={r.providerCode} />
                      {r.isLtr && (
                        <span className="rounded-full bg-indigo-50 px-1.5 py-0.5 text-[10px] font-semibold text-indigo-600 dark:bg-indigo-500/10 dark:text-indigo-400">LTR</span>
                      )}
                    </span>
                  </td>
                  <td className="py-3 text-slate-600 dark:text-slate-300">
                    {c ? (
                      <span className="inline-flex items-center gap-1.5">
                        <span>{c.flag}</span> {c.name}
                      </span>
                    ) : (
                      '—'
                    )}
                  </td>
                  <td className="py-3 text-slate-600 dark:text-slate-300">
                    <span className="inline-flex items-center gap-1.5">
                      {formatPhoneDisplay(r.phoneNumber)}
                      <button
                        onClick={() => handleCopy(r.id, r.phoneNumber)}
                        title={copiedId === r.id ? 'Copied' : 'Copy'}
                        className={copiedId === r.id ? 'text-emerald-600 dark:text-emerald-400' : 'text-slate-400 hover:text-slate-700 dark:text-slate-500 dark:hover:text-slate-300'}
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
                  <td className="py-3 text-slate-600 dark:text-slate-300">
                    {lastCode ? (
                      <span className="inline-flex items-center gap-1.5 text-emerald-600 dark:text-emerald-400">
                        <CheckIcon width={13} height={13} /> {lastCode.code}
                        <button
                          onClick={() => handleCopy(`code-${r.id}`, lastCode.code)}
                          title={copiedId === `code-${r.id}` ? 'Copied' : 'Copy'}
                          className={copiedId === `code-${r.id}` ? 'text-emerald-600 dark:text-emerald-400' : 'text-slate-400 hover:text-slate-700 dark:text-slate-500 dark:hover:text-slate-300'}
                        >
                          {copiedId === `code-${r.id}` ? <CheckIcon width={13} height={13} /> : <CopyIcon width={13} height={13} />}
                        </button>
                      </span>
                    ) : (
                      <span className="text-slate-400 dark:text-slate-500">{r.status === 'WAITING' ? 'Waiting…' : '—'}</span>
                    )}
                  </td>
                  <td className="py-3 font-medium text-slate-900 dark:text-slate-100">{formatPrice(r.costCents)}</td>
                  <td className="py-3 text-slate-500 dark:text-slate-400">
                    <span className="inline-flex items-center gap-1.5">
                      <ClockIcon width={13} height={13} className="text-amber-500" />
                      {/* Date + time, not just clock time — a bare "12:09" can't tell
                          today's rental from yesterday's at the same time of day.
                          UTC, matching the "Time is in UTC time zone" note above the
                          table — deterministic across server and client, so unlike
                          viewer-local time this needs no hydration workaround. */}
                      {new Date(r.createdAt).toLocaleString('en-GB', {
                        day: '2-digit',
                        month: 'short',
                        hour: '2-digit',
                        minute: '2-digit',
                        timeZone: 'UTC',
                      })}
                    </span>
                  </td>
                  <td className="py-3 text-slate-500 dark:text-slate-400">
                    {/* WAITING: counts up from createdAt — the "history" list this
                        renders from is silently re-fetched every 3s (see the poll
                        effect above), so this recomputes and visibly ticks on its
                        own without a dedicated setInterval/clock state here.
                        Once a code lands, freeze it as the total time that took —
                        more useful than re-showing the same date/time already in
                        the Time column, and matches Tell A Bot's own pattern (a
                        countdown while waiting, a fixed value once resolved). */}
                    {lastCode
                      ? `Received in ${formatDurationSeconds(
                          (new Date(lastCode.receivedAt).getTime() - new Date(r.createdAt).getTime()) / 1000,
                        )}`
                      : r.status === 'WAITING'
                        ? formatDurationSeconds((now - new Date(r.createdAt).getTime()) / 1000)
                        : '—'}
                  </td>
                  <td className="max-w-[200px] truncate py-3 text-slate-500 dark:text-slate-400" title={lastCode?.fullText ?? undefined}>
                    {lastCode?.fullText ?? '—'}
                  </td>
                  <td className="py-3 text-right">
                    <div className="flex justify-end gap-1.5">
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
                          className="rounded-lg p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600 dark:text-slate-500 dark:hover:bg-rose-500/10 dark:hover:text-rose-400"
                        >
                          <XIcon width={14} height={14} />
                        </button>
                      )}
                      {!r.isLtr && r.multipleSms && (r.status === 'WAITING' || r.status === 'RECEIVED') && (
                        <button
                          onClick={() => handleResend(r.id)}
                          disabled={resendingId === r.id}
                          title="Get another code on this same number — charges an extra fee"
                          aria-label="Get another code"
                          className="rounded-lg p-1.5 text-slate-400 hover:bg-indigo-50 hover:text-indigo-600 disabled:opacity-50 dark:text-slate-500 dark:hover:bg-indigo-500/10 dark:hover:text-indigo-400"
                        >
                          <MessageSquareIcon width={14} height={14} />
                        </button>
                      )}
                      {/* Standard pattern (matches Tell A Bot etc.): a row-level "buy
                          again" shortcut only makes sense once this rental is actually
                          done — WAITING/RECEIVED are still current, so "renewing" them
                          reads as a second concurrent purchase, not a repeat. LTR rows
                          skip this entirely — they already have the auto-renew toggle
                          above as their one renewal mechanism; showing both here would
                          be two overlapping ways to do the same thing. */}
                      {!r.isLtr && (r.status === 'FINISHED' || r.status === 'EXPIRED' || r.status === 'CANCELLED') && (
                        <button
                          onClick={() => handleRenew(r)}
                          disabled={renewingId === r.id}
                          className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-2.5 py-1.5 text-xs font-medium text-white hover:bg-indigo-500 disabled:opacity-50"
                        >
                          <RefreshIcon width={13} height={13} /> {renewingId === r.id ? 'Renewing…' : 'Renew'}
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
          <p className="py-8 text-center text-sm text-slate-400 dark:text-slate-500">No rentals found.</p>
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
    </div>
  );
}
