'use client';

import { useEffect, useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import { SearchIcon } from '../icons';
import { ServiceAvatar } from './ServiceAvatar';
import { formatPrice } from '@/lib/format';
import { RentNumberModal } from '@/components/dashboard/RentNumberModal';

interface ServiceOption {
  code: string;
  name: string;
  category: string;
  priceCents: number;
  ltrDailyPriceCents?: number | null;
  rentMinutes: number;
}

// Per explicit request: "every page e 40 ta kore dekhabe" — 40 cards per page.
const PAGE_SIZE = 40;

/** Full, paginated version of the homepage's pricing preview — same search + category-tab pattern, real pagination over the real catalog instead of a scroll container. */
export function PricingPageGrid({ services, initialQuery = '' }: { services: ServiceOption[]; initialQuery?: string }) {
  const router = useRouter();
  const [search, setSearch] = useState(initialQuery);
  const [category, setCategory] = useState('');
  const [page, setPage] = useState(1);
  // Defaults to "not logged in" — a click that fires before this resolves
  // just goes through the login redirect below instead of silently doing
  // nothing, same as an actually-logged-out visitor.
  const [loggedIn, setLoggedIn] = useState(false);
  const [openCode, setOpenCode] = useState<string | null>(null);

  useEffect(() => {
    fetch('/api/me', { cache: 'no-store' })
      .then((res) => setLoggedIn(res.ok))
      .catch(() => setLoggedIn(false));
  }, []);

  function handleSelect(code: string) {
    if (loggedIn) {
      setOpenCode(code);
      return;
    }
    // Not logged in — the redirect target carries the service code through
    // login so RentNumberButton on the Dashboard can auto-open pre-selected
    // (see dashboard/page.tsx's `?service=` handling) instead of dropping
    // the visitor's choice on the floor.
    router.push(`/login?redirect=${encodeURIComponent(`/dashboard?service=${code}`)}`);
  }

  const categories = useMemo(() => {
    const set = new Set(services.map((s) => s.category));
    return Array.from(set).sort();
  }, [services]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return services.filter((s) => {
      const matchesQuery = !q || s.name.toLowerCase().includes(q) || s.code.toLowerCase().includes(q);
      const matchesCategory = !category || s.category === category;
      return matchesQuery && matchesCategory;
    });
  }, [services, search, category]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  // Reset to page 1 whenever the filtered set changes shape (a new search/category
  // can easily leave the current page out of range) — adjusted during render
  // rather than in an effect, so it commits before a stale empty page ever paints.
  const [pageForFilterKey, setPageForFilterKey] = useState(`${search}|${category}`);
  const filterKey = `${search}|${category}`;
  if (filterKey !== pageForFilterKey) {
    setPageForFilterKey(filterKey);
    if (page !== 1) setPage(1);
  }
  const clampedPage = Math.min(page, totalPages);
  const pageItems = filtered.slice((clampedPage - 1) * PAGE_SIZE, clampedPage * PAGE_SIZE);
  const rangeStart = filtered.length === 0 ? 0 : (clampedPage - 1) * PAGE_SIZE + 1;
  const rangeEnd = Math.min(clampedPage * PAGE_SIZE, filtered.length);

  return (
    <div>
      <div className="flex flex-col items-center gap-3 sm:flex-row sm:justify-between">
        <div className="relative w-full max-w-sm">
          <SearchIcon className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 dark:text-slate-500" width={16} height={16} />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder={`Filter ${services.length}+ services by name...`}
            className="w-full rounded-lg border border-slate-200 bg-white py-2.5 pl-9 pr-3 text-sm text-slate-900 placeholder:text-slate-400 shadow-sm focus:outline-none focus:ring-2 focus:ring-indigo-500/30 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100 dark:placeholder:text-slate-500"
          />
        </div>
        {/* Static, not a live selector — every number here is US-issued; there's
            no real per-country catalog to switch between yet. */}
        <span className="flex shrink-0 items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3.5 py-2.5 text-sm text-slate-600 shadow-sm dark:border-slate-700 dark:bg-slate-900 dark:text-slate-400">
          🇺🇸 United States
        </span>
      </div>

      {categories.length > 1 && (
        <div className="mt-5 flex flex-wrap gap-2">
          <button
            onClick={() => setCategory('')}
            className={`rounded-full px-3.5 py-1.5 text-xs font-medium transition-colors ${
              category === ''
                ? 'bg-indigo-600 text-white'
                : 'border border-slate-200 bg-white text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-400 dark:hover:bg-slate-800'
            }`}
          >
            All Services ({services.length})
          </button>
          {categories.map((c) => (
            <button
              key={c}
              onClick={() => setCategory(c)}
              className={`rounded-full px-3.5 py-1.5 text-xs font-medium transition-colors ${
                category === c
                  ? 'bg-indigo-600 text-white'
                  : 'border border-slate-200 bg-white text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-400 dark:hover:bg-slate-800'
              }`}
            >
              {c}
            </button>
          ))}
        </div>
      )}

      <div className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {pageItems.map((s) => (
          <button
            key={s.code}
            type="button"
            onClick={() => handleSelect(s.code)}
            className="flex items-center gap-3 rounded-xl border border-slate-200 bg-white p-4 text-left shadow-sm transition-shadow hover:shadow-md hover:border-indigo-300 dark:border-slate-700 dark:bg-slate-900 dark:hover:border-indigo-500/50"
          >
            <ServiceAvatar name={s.name} code={s.code} size={38} />
            <div className="min-w-0 flex-1">
              <p className="text-[10px] font-semibold uppercase tracking-wide text-slate-400 dark:text-slate-500">United States</p>
              <p className="truncate font-medium text-slate-900 dark:text-slate-100">{s.name}</p>
            </div>
            <span className="shrink-0 font-semibold tabular-nums text-indigo-600 dark:text-indigo-400">{formatPrice(s.priceCents)}</span>
          </button>
        ))}
        {filtered.length === 0 && (
          <p className="col-span-full py-16 text-center text-sm text-slate-400 dark:text-slate-500">No services match &quot;{search}&quot;.</p>
        )}
      </div>

      {filtered.length > 0 && (
        <div className="mt-8 flex flex-col items-center justify-between gap-3 sm:flex-row">
          <p className="text-sm text-slate-500 dark:text-slate-400">
            Showing {rangeStart}–{rangeEnd} of {filtered.length} results
          </p>
          <div className="flex items-center gap-1.5">
            <button
              onClick={() => setPage((p) => Math.max(1, p - 1))}
              disabled={clampedPage === 1}
              className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-sm font-medium text-slate-600 hover:bg-slate-50 disabled:opacity-40 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-400 dark:hover:bg-slate-800"
            >
              Previous
            </button>
            {Array.from({ length: totalPages }, (_, i) => i + 1).map((n) => (
              <button
                key={n}
                onClick={() => setPage(n)}
                className={`h-8 w-8 rounded-lg text-sm font-medium transition-colors ${
                  n === clampedPage
                    ? 'bg-indigo-600 text-white'
                    : 'border border-slate-200 bg-white text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-400 dark:hover:bg-slate-800'
                }`}
              >
                {n}
              </button>
            ))}
            <button
              onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
              disabled={clampedPage === totalPages}
              className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-sm font-medium text-slate-600 hover:bg-slate-50 disabled:opacity-40 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-400 dark:hover:bg-slate-800"
            >
              Next
            </button>
          </div>
        </div>
      )}

      {openCode && (
        <RentNumberModal services={services} initialServiceCode={openCode} onClose={() => setOpenCode(null)} />
      )}
    </div>
  );
}
