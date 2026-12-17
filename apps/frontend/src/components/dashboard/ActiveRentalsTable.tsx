'use client';

import { useEffect, useRef, useState } from 'react';
import { ProviderCodeBadge } from '@/components/ProviderCodeBadge';
import { SearchInput } from '@/components/SearchInput';
import { TablePagination } from '@/components/TablePagination';
import { LoadingOverlay } from '@/components/LoadingOverlay';
import { CheckIcon, ClockIcon, CopyIcon, MessageSquareIcon, RefreshIcon, XIcon } from '@/components/icons';
import { countryFromPhoneNumber, formatPhoneDisplay } from '@/lib/phoneCountry';
import { formatDurationSeconds, formatPrice, formatTimeLeft, type Rental } from '@/lib/dashboardFormat';
import { useRentalsPolling, useRentalsStore } from '@/stores/rentalsStore';
import type { Paginated } from '@/lib/pagination';
import { mutate } from '@/lib/mutate';

const PAGE_SIZE = 6;
// Slightly above the backend proxy's own 15s timeout (serverApi.ts's
// BACKEND_TIMEOUT_MS) — that one almost always wins the race and returns a
// clean 502 the .catch below already handles. This is the hard backstop
// for the rarer case where even that doesn't arrive (a stalled connection
// between the browser and this app's own server, not the backend) — a
// real incident this guards against: without it, a hung fetch here left
// `loading` stuck true, and with it true the table never falls back to its
// own "No active rentals" empty state no matter how many rentals actually
// remain — the spinner just sits there until a full page reload abandons
// the stuck request and starts fresh.
const FETCH_TIMEOUT_MS = 20_000;

export function ActiveRentalsTable({
  initialRentals,
  initialHistory,
}: {
  initialRentals: Rental[];
  initialHistory: Paginated<Rental>;
}) {
  // Keeps the shared store (sidebar badge, dashboard stat tiles) hydrated —
  // this table's own rows come from `history` below, fetched/paginated
  // independently so its "24 active rentals, 6 per page" view doesn't
  // depend on the store's unpaginated 50-row cap.
  useRentalsPolling();
  useEffect(() => {
    useRentalsStore.getState().hydrate({ rentals: initialRentals });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const [history, setHistory] = useState<Paginated<Rental>>(initialHistory);
  const [page, setPage] = useState(initialHistory.page);
  const [searchInput, setSearchInput] = useState('');
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(false);
  const [now, setNow] = useState(() => Date.now());
  const [renewingId, setRenewingId] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  useEffect(() => {
    const interval = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(interval);
  }, []);

  const requestIdRef = useRef(0);
  function refetch(overrides: { page?: number; search?: string } = {}, opts: { silent?: boolean } = {}) {
    const requestId = ++requestIdRef.current;
    const params = new URLSearchParams({
      status: 'WAITING,RECEIVED',
      page: String(overrides.page ?? page),
      limit: String(PAGE_SIZE),
    });
    const s = overrides.search ?? search;
    if (s) params.set('search', s);
    if (!opts.silent) setLoading(true);
    const effectivePage = overrides.page ?? page;
    return fetch(`/api/rentals/history?${params.toString()}`, {
      cache: 'no-store',
      signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
    })
      .then((res) => (res.ok ? res.json() : null))
      .then((data: Paginated<Rental> | null) => {
        if (!data || requestIdRef.current !== requestId) return;
        // ADR-006: same "empty page past the end" correction as
        // RentalsClient/usePaginatedList — step back a page instead of
        // showing an empty table when the last active rental on this page
        // was just cancelled. setPage triggers the effect below to
        // refetch at the corrected page.
        if (data.items.length === 0 && effectivePage > 1) {
          setPage(effectivePage - 1);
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

  // First paint already has server-matching data from page.tsx — skip the redundant duplicate fetch.
  const isFirstRun = useRef(true);
  useEffect(() => {
    if (isFirstRun.current) {
      isFirstRun.current = false;
      return;
    }
    refetch();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [page, search]);

  // Silent background refresh so a code arriving (or a fresh rental from the
  // "Rent Number" modal) shows up here without the user having to search or
  // page to trigger a refetch — same 3s cadence as the /rentals page's own.
  const refetchRef = useRef(refetch);
  useEffect(() => {
    refetchRef.current = refetch;
  });
  useEffect(() => {
    const interval = setInterval(() => refetchRef.current({}, { silent: true }), 3000);
    return () => clearInterval(interval);
  }, []);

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

  function handleCopy(key: string, value: string) {
    navigator.clipboard
      ?.writeText(value)
      .then(() => {
        setCopiedKey(key);
        setTimeout(() => setCopiedKey((current) => (current === key ? null : current)), 1500);
      })
      .catch(() => {});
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

  async function handleCancel(id: string) {
    setBusyId(id);
    try {
      await mutate(
        `/api/rentals/${id}/cancel`,
        { method: 'POST' },
        { loading: 'Cancelling…', success: 'Rental cancelled.' },
      );
    } catch {
      return;
    } finally {
      setBusyId(null);
    }
    useRentalsStore.getState().refresh();
    refetch();
  }

  async function handleResend(id: string) {
    setBusyId(id);
    try {
      await mutate(
        `/api/rentals/${id}/resend`,
        { method: 'POST' },
        { loading: 'Requesting another code…', success: 'Charged — listening for another code.' },
      );
    } catch {
      return;
    } finally {
      setBusyId(null);
    }
    useRentalsStore.getState().refresh();
    refetch();
  }

  return (
    <div className="mt-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">Active &amp; Waiting Rentals</h2>
          <p className="text-xs text-slate-500 dark:text-slate-400">Real-time numbers currently listening for incoming SMS codes</p>
        </div>
        <SearchInput
          value={searchInput}
          onChange={setSearchInput}
          onSubmit={handleSearchSubmit}
          onClear={handleClearSearch}
          placeholder="Search phone or service"
          className="w-64 min-w-0 flex-1 sm:flex-none"
        />
      </div>

      {history.items.length === 0 && !loading ? (
        <p className="mt-6 text-center text-sm text-slate-400 dark:text-slate-500">No active rentals — rent a number to get started.</p>
      ) : (
        <>
          <p className="mt-3 mb-1 text-xs text-slate-400 sm:hidden dark:text-slate-500">Swipe the table to see more →</p>
          <div className="relative overflow-x-auto">
          {loading && <LoadingOverlay />}
          {/* table-fixed + an explicit width per column — otherwise the browser's
              default auto layout recomputes every column's width from its
              content on every render, and Timer/Time Left's text length
              changes every second (poll tick), which visibly shrinks/jitters
              every OTHER column in lockstep as the ticking cells resize. */}
          <table className="w-full min-w-[1350px] table-fixed text-sm">
            <thead className="text-left text-xs text-slate-500 dark:text-slate-400">
              <tr className="border-b border-slate-100 dark:border-slate-800">
                <th className="w-[130px] pb-2 font-medium">Service</th>
                <th className="w-[130px] pb-2 font-medium">Country</th>
                <th className="w-[150px] pb-2 font-medium">Phone Number</th>
                <th className="w-[140px] pb-2 font-medium">SMS Received</th>
                <th className="w-[130px] pb-2 font-medium">Time</th>
                <th className="w-[120px] pb-2 font-medium">Timer</th>
                <th className="w-[110px] pb-2 font-medium">Time Left</th>
                <th className="w-[90px] pb-2 font-medium">Price</th>
                <th className="w-[180px] pb-2 font-medium">Message</th>
                <th className="w-[160px] pb-2 text-right font-medium">Action</th>
              </tr>
            </thead>
            <tbody>
              {history.items.map((r) => {
                const country = countryFromPhoneNumber(r.phoneNumber);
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
                      {country ? (
                        <span className="inline-flex items-center gap-1.5">
                          <span>{country.flag}</span> {country.name}
                        </span>
                      ) : (
                        '—'
                      )}
                    </td>
                    <td className="py-3 text-slate-600 dark:text-slate-300">
                      <span className="inline-flex items-center gap-1.5">
                        {formatPhoneDisplay(r.phoneNumber)}
                        <button
                          onClick={() => handleCopy(`ph-${r.id}`, r.phoneNumber)}
                          title={copiedKey === `ph-${r.id}` ? 'Copied' : 'Copy'}
                          className={copiedKey === `ph-${r.id}` ? 'text-emerald-600 dark:text-emerald-400' : 'text-slate-400 hover:text-slate-700 dark:text-slate-500 dark:hover:text-slate-300'}
                        >
                          {copiedKey === `ph-${r.id}` ? <CheckIcon width={13} height={13} /> : <CopyIcon width={13} height={13} />}
                        </button>
                      </span>
                    </td>
                    <td className="py-3 text-slate-600 dark:text-slate-300">
                      {lastCode ? (
                        <span className="inline-flex items-center gap-1.5 text-emerald-600 dark:text-emerald-400">
                          <CheckIcon width={13} height={13} /> {lastCode.code}
                          <button
                            onClick={() => handleCopy(`code-${r.id}`, lastCode.code)}
                            title={copiedKey === `code-${r.id}` ? 'Copied' : 'Copy'}
                            className={copiedKey === `code-${r.id}` ? 'text-emerald-600 dark:text-emerald-400' : 'text-slate-400 hover:text-slate-700 dark:text-slate-500 dark:hover:text-slate-300'}
                          >
                            {copiedKey === `code-${r.id}` ? <CheckIcon width={13} height={13} /> : <CopyIcon width={13} height={13} />}
                          </button>
                        </span>
                      ) : (
                        <span className="text-slate-400 dark:text-slate-500">Waiting…</span>
                      )}
                    </td>
                    <td className="py-3 text-slate-500 dark:text-slate-400">
                      <span className="inline-flex items-center gap-1.5">
                        <ClockIcon width={13} height={13} className="text-amber-500" />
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
                      {lastCode
                        ? `Received in ${formatDurationSeconds(
                            (new Date(lastCode.receivedAt).getTime() - new Date(r.createdAt).getTime()) / 1000,
                          )}`
                        : formatDurationSeconds((now - new Date(r.createdAt).getTime()) / 1000)}
                    </td>
                    <td className="py-3 text-amber-600 dark:text-amber-400">
                      {r.isLtr && r.autoRenew ? (
                        <span title="Auto-renews daily — this only resets the countdown, it doesn't expire the number.">
                          Renews in {formatTimeLeft(r.expiresAt, now)}
                        </span>
                      ) : !r.isLtr && r.status === 'WAITING' && new Date(r.expiresAt).getTime() <= now ? (
                        // The backend no longer force-expires a WAITING rental the instant
                        // expiresAt passes — it keeps checking the provider for up to 30 more
                        // minutes in case a code is just running late (see
                        // rental-polling.processor.ts). This row only still exists here at
                        // all because it's still WAITING, so "Expired" would be a flat lie —
                        // the rental's nominal window is up, but we're still actually trying.
                        <span title="Past its usual window, but we're still checking in case the code is just running late.">
                          Still checking…
                        </span>
                      ) : (
                        formatTimeLeft(r.expiresAt, now)
                      )}
                    </td>
                    <td className="py-3 font-medium text-emerald-600 dark:text-emerald-400">{formatPrice(r.costCents)}</td>
                    <td className="max-w-[220px] truncate py-3 text-slate-500 dark:text-slate-400" title={lastCode?.fullText ?? undefined}>
                      {lastCode?.fullText ?? '—'}
                    </td>
                    <td className="py-3 text-right">
                      <div className="flex justify-end gap-1.5">
                        {r.status === 'WAITING' && (
                          <button
                            onClick={() => handleCancel(r.id)}
                            disabled={busyId === r.id}
                            title="Cancel"
                            aria-label="Cancel rental"
                            className="rounded-lg p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600 disabled:opacity-50 dark:text-slate-500 dark:hover:bg-rose-500/10 dark:hover:text-rose-400"
                          >
                            <XIcon width={14} height={14} />
                          </button>
                        )}
                        {!r.isLtr && r.multipleSms && (r.status === 'WAITING' || r.status === 'RECEIVED') && (
                          <button
                            onClick={() => handleResend(r.id)}
                            disabled={busyId === r.id}
                            title="Get another code on this same number — charges an extra fee"
                            aria-label="Get another code"
                            className="rounded-lg p-1.5 text-slate-400 hover:bg-indigo-50 hover:text-indigo-600 disabled:opacity-50 dark:text-slate-500 dark:hover:bg-indigo-500/10 dark:hover:text-indigo-400"
                          >
                            <MessageSquareIcon width={14} height={14} />
                          </button>
                        )}
                        {/* Short-term only waits for its code to actually hide this —
                            LTR rentals stay 'WAITING' for their whole life by design
                            (they never become RECEIVED), so gating on status here would
                            permanently hide Renew for every LTR row. */}
                        {(r.isLtr || r.status === 'RECEIVED') && (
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
          </div>
        </>
      )}

      {history.total > 0 && (
        <div className="mt-3">
          <TablePagination
            page={history.page}
            pageCount={history.pageCount}
            totalItems={history.total}
            onPageChange={setPage}
            pageSize={PAGE_SIZE}
          />
        </div>
      )}
    </div>
  );
}
