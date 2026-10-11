'use client';

import { useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { usePathname } from 'next/navigation';
import toast from 'react-hot-toast';
import { ClockIcon, MessageSquareIcon, PlusIcon } from './icons';
import { SearchInput } from './SearchInput';
import { LoadingOverlay } from './LoadingOverlay';
import { TablePagination } from './TablePagination';
import { formatPrice } from '@/lib/format';
import { useRentalsStore } from '@/stores/rentalsStore';
import { DEFAULT_PAGE_SIZE, DEFAULT_TAB_KEY, TERM_TABS, findTab } from '@/lib/rentalTabs';
import type { Paginated } from '@/lib/pagination';

export interface BrowseService {
  code: string;
  name: string;
  category: string;
  priceCents: number;
  ltrDailyPriceCents: number | null;
  multipleSms: boolean;
  rentMinutes: number;
  /** Real, platform-wide — not scoped to the viewer's own rentals. */
  totalRentals: number;
  /** Null (not 0%) when the service has no rentals yet — there's no rate to report. */
  successRatePercent: number | null;
  /** Real top-10-by-volume flag, not a manually curated label. */
  popular: boolean;
  /**
   * Real, provider-reported count (Tell A Bot's own docs call it
   * "approximate"), summed across every active provider mapped to this
   * service. Null — not 0 — when no active provider currently reports
   * stock for it, which is the normal state today (no catalog-capable
   * provider is active yet).
   */
  availableStock: number | null;
}

type PaginatedServices = Paginated<BrowseService>;

export function ServicesClient({
  initialHistory,
  initialTabKey,
  initialSearch,
}: {
  initialHistory: PaginatedServices;
  initialTabKey: string;
  initialSearch: string;
}) {
  const router = useRouter();
  const pathname = usePathname();

  const [tab, setTab] = useState(initialTabKey);
  const [history, setHistory] = useState(initialHistory);
  const [page, setPage] = useState(initialHistory.page);
  const [limit, setLimit] = useState(initialHistory.limit);
  const [searchInput, setSearchInput] = useState(initialSearch);
  const [search, setSearch] = useState(initialSearch);
  const [loading, setLoading] = useState(false);
  const [rentingCode, setRentingCode] = useState<string | null>(null);
  const [errors, setErrors] = useState<Record<string, string>>({});

  function syncUrl(next: { tab?: string; page?: number; limit?: number; search?: string }) {
    const merged = {
      tab: next.tab ?? tab,
      page: next.page ?? page,
      limit: next.limit ?? limit,
      search: next.search ?? search,
    };
    const params = new URLSearchParams();
    if (merged.tab !== DEFAULT_TAB_KEY) params.set('tab', merged.tab);
    if (merged.page !== 1) params.set('page', String(merged.page));
    if (merged.limit !== DEFAULT_PAGE_SIZE) params.set('limit', String(merged.limit));
    if (merged.search) params.set('search', merged.search);
    const qs = params.toString();
    router.replace(qs ? `${pathname}?${qs}` : pathname, { scroll: false });
  }

  // Bumped on every refetch call; a response only gets applied if it's
  // still the most recent one requested — without this, rapid pagination/
  // filter changes could let an earlier, slower response land after a
  // later, faster one and silently overwrite the newer table data.
  const requestIdRef = useRef(0);

  function refetch(overrides: { tab?: string; page?: number; limit?: number; search?: string } = {}) {
    const requestId = ++requestIdRef.current;
    const merged = {
      tab: overrides.tab ?? tab,
      page: overrides.page ?? page,
      limit: overrides.limit ?? limit,
      search: overrides.search ?? search,
    };
    const params = new URLSearchParams({ page: String(merged.page), limit: String(merged.limit) });
    if (merged.search) params.set('search', merged.search);
    params.set('type', findTab(merged.tab).isLtr ? 'long' : 'short');
    setLoading(true);
    return fetch(`/api/services/browse?${params.toString()}`, { cache: 'no-store' })
      .then((res) => (res.ok ? res.json() : null))
      .then((data: PaginatedServices | null) => {
        if (data && requestIdRef.current === requestId) setHistory(data);
      })
      .catch(() => {
        // transient network error — keep whatever was last on screen
      })
      .finally(() => {
        if (requestIdRef.current === requestId) setLoading(false);
      });
  }

  const isFirstRun = useRef(true);
  useEffect(() => {
    if (isFirstRun.current) {
      isFirstRun.current = false;
      return;
    }
    refetch();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [page, limit, search, tab]);

  function handleTabClick(key: string) {
    setTab(key);
    setPage(1);
    syncUrl({ tab: key, page: 1 });
  }

  function handlePageChange(next: number) {
    setPage(next);
    syncUrl({ page: next });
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

  async function handleRent(service: BrowseService) {
    setErrors((e) => ({ ...e, [service.code]: '' }));
    setRentingCode(service.code);
    // Toast alongside the existing inline per-row error text (left as-is
    // below) — same loading→success/error feedback every other rental
    // action (cancel, resend, renew) already gives.
    const toastId = toast.loading(`Renting ${service.name}…`);
    try {
      const res = await fetch('/api/rentals', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          serviceCode: service.code,
          ...(findTab(tab).isLtr && { isLtr: true }),
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        const message = data.message ?? 'Could not rent a number right now.';
        setErrors((e) => ({ ...e, [service.code]: message }));
        toast.error(message, { id: toastId });
        return;
      }
      toast.success('Number rented.', { id: toastId });
      useRentalsStore.getState().refresh();
      router.push('/rentals');
    } catch {
      const message = 'Could not reach the server. Please try again.';
      setErrors((e) => ({ ...e, [service.code]: message }));
      toast.error(message, { id: toastId });
    } finally {
      setRentingCode(null);
    }
  }

  return (
    <div className="flex h-full min-h-0 flex-1 flex-col rounded-2xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900">
      <div className="mb-4 flex shrink-0 flex-wrap items-start justify-between gap-3">
        <div>
          <div className="flex items-center gap-2 text-sm">
            {TERM_TABS.map((t, i) => (
              <span key={t.key} className="flex items-center gap-2">
                {i > 0 && <span className="text-slate-300 dark:text-slate-600">/</span>}
                <button
                  type="button"
                  onClick={() => handleTabClick(t.key)}
                  className={tab === t.key ? 'font-semibold text-slate-900 dark:text-slate-100' : 'text-slate-400 hover:text-slate-600 dark:text-slate-500 dark:hover:text-slate-400'}
                >
                  {t.label}
                </button>
              </span>
            ))}
          </div>
          <p className="mt-1 pl-1 text-xs text-slate-400 dark:text-slate-500">Time is in UTC time zone</p>
        </div>

        <SearchInput
          value={searchInput}
          onChange={setSearchInput}
          onSubmit={handleSearchSubmit}
          onClear={handleClearSearch}
          placeholder="Search a service..."
          className="w-64"
        />
      </div>

      <div className="relative min-h-0 flex-1 overflow-y-auto">
        {loading && <LoadingOverlay />}
        {history.items.length === 0 ? (
          <p className="py-10 text-center text-sm text-slate-400 dark:text-slate-500">
            {tab === 'long' ? 'No services currently offer long-term rentals.' : `No services match "${search}".`}
          </p>
        ) : (
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
            {history.items.map((s) => {
              const isLtr = findTab(tab).isLtr;
              const unitPriceCents = isLtr ? s.ltrDailyPriceCents! : s.priceCents;
              return (
                <div key={s.code} className="flex flex-col rounded-2xl border border-slate-200 p-4 dark:border-slate-700">
                  <div className="flex items-start justify-between gap-2">
                    <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">{s.name}</h2>
                    {s.popular && (
                      <span className="shrink-0 rounded-full bg-emerald-50 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-emerald-600 dark:bg-emerald-500/10 dark:text-emerald-400">
                        Popular
                      </span>
                    )}
                  </div>
                  <p className="text-xs text-slate-400 dark:text-slate-500">{s.category}</p>

                  <dl className="mt-3 space-y-1.5 text-xs">
                    <div className="flex items-center justify-between">
                      <dt className="flex items-center gap-1.5 text-slate-500 dark:text-slate-400">
                        <ClockIcon width={12} height={12} /> Rental window
                      </dt>
                      <dd className="font-medium text-slate-700 dark:text-slate-300">{s.rentMinutes} min</dd>
                    </div>
                    {s.multipleSms && (
                      <div className="flex items-center justify-between">
                        <dt className="flex items-center gap-1.5 text-slate-500 dark:text-slate-400">
                          <MessageSquareIcon width={12} height={12} /> Multiple codes
                        </dt>
                        <dd className="font-medium text-emerald-600 dark:text-emerald-400">Supported</dd>
                      </div>
                    )}
                    <div className="flex items-center justify-between">
                      <dt className="text-slate-500 dark:text-slate-400">Available stock</dt>
                      <dd className="font-medium text-slate-700 dark:text-slate-300">
                        {s.availableStock !== null ? `~${s.availableStock} numbers` : <span className="text-slate-400 dark:text-slate-500">—</span>}
                      </dd>
                    </div>
                    <div className="flex items-center justify-between">
                      <dt className="text-slate-500 dark:text-slate-400">Countries</dt>
                      {/* Real, constant fact — every provider this system
                          integrates with (SMS-Man, Tell A Bot) is US-only
                          today, not a per-service value. */}
                      <dd className="font-medium text-slate-700 dark:text-slate-300">1 Region (US)</dd>
                    </div>
                    <div className="flex items-center justify-between">
                      <dt className="text-slate-500 dark:text-slate-400">Success rate</dt>
                      <dd className="font-medium text-slate-700 dark:text-slate-300">
                        {s.successRatePercent !== null ? (
                          <span className="text-emerald-600 dark:text-emerald-400">{s.successRatePercent}%</span>
                        ) : (
                          <span className="text-slate-400 dark:text-slate-500">No rentals yet</span>
                        )}
                      </dd>
                    </div>
                  </dl>

                  {errors[s.code] && <p className="mt-2 text-xs text-rose-600 dark:text-rose-400">{errors[s.code]}</p>}

                  <div className="mt-3 flex items-center justify-between border-t border-slate-100 pt-3 dark:border-slate-800">
                    <div>
                      <p className="text-[11px] text-slate-400 dark:text-slate-500">{isLtr ? 'Price / day' : 'Starts from'}</p>
                      <p className="text-base font-bold text-indigo-600 dark:text-indigo-400">
                        {unitPriceCents !== undefined ? formatPrice(unitPriceCents) : '—'}
                      </p>
                    </div>
                    <button
                      onClick={() => handleRent(s)}
                      disabled={rentingCode === s.code}
                      className="flex items-center gap-1 rounded-lg bg-indigo-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-indigo-500 disabled:opacity-50"
                    >
                      <PlusIcon width={12} height={12} /> {rentingCode === s.code ? 'Renting…' : 'Rent'}
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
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
