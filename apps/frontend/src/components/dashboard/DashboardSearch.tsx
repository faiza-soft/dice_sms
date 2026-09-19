'use client';

import { useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { SearchIcon } from '../icons';
import { formatPrice } from '@/lib/format';

interface SearchResults {
  services: { code: string; name: string; priceCents: number }[];
  rentals: { id: string; phoneNumber: string; serviceName: string; status: string }[];
}

const EMPTY_RESULTS: SearchResults = { services: [], rentals: [] };
const DEBOUNCE_MS = 300;

/**
 * Was a dead `<input>` with no handler at all — GET /search (new) backs
 * this now. Results link out to existing pages rather than reaching into
 * RentNumberButton/RentalDetailModal's own local modal state from here:
 * /services already has a real per-row "Rent" action and now reads a `q`
 * deep-link (see services/page.tsx), and /rentals already reads `search`
 * (see rentalTabs.ts/RentalsClient) — both were one small addition away
 * from being genuine destinations instead of needing new cross-component
 * plumbing.
 */
export function DashboardSearch() {
  const router = useRouter();
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<SearchResults>(EMPTY_RESULTS);
  const [open, setOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const debounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    if (debounceRef.current) clearTimeout(debounceRef.current);
    const q = query.trim();
    // An empty query needs no fetch and no cleared state — the dropdown
    // below only ever renders results when hasQuery is true, so a stale
    // `results` value sitting unused in state while the box is empty is
    // harmless, and skipping the reset avoids a synchronous setState call
    // in the effect body itself (react-hooks/set-state-in-effect).
    if (!q) return;

    debounceRef.current = setTimeout(async () => {
      setLoading(true);
      try {
        const res = await fetch(`/api/search?q=${encodeURIComponent(q)}`, { cache: 'no-store' });
        setResults(res.ok ? await res.json() : EMPTY_RESULTS);
      } finally {
        setLoading(false);
      }
    }, DEBOUNCE_MS);
    return () => {
      if (debounceRef.current) clearTimeout(debounceRef.current);
    };
  }, [query]);

  function goToService(name: string) {
    setOpen(false);
    setQuery('');
    router.push(`/services?q=${encodeURIComponent(name)}`);
  }

  function goToRental(phoneNumber: string) {
    setOpen(false);
    setQuery('');
    router.push(`/rentals?search=${encodeURIComponent(phoneNumber)}`);
  }

  const hasQuery = query.trim().length > 0;
  const hasResults = results.services.length > 0 || results.rentals.length > 0;

  return (
    <div className="relative hidden md:block md:w-48 lg:w-64">
      <SearchIcon className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 dark:text-slate-500" width={16} height={16} />
      <input
        type="text"
        value={query}
        onChange={(e) => setQuery(e.target.value)}
        onFocus={() => setOpen(true)}
        onBlur={() => setTimeout(() => setOpen(false), 150)}
        placeholder="Search service, code..."
        className="w-full rounded-lg border border-slate-200 bg-slate-50 py-2 pl-9 pr-3 text-sm text-slate-700 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-indigo-500/30 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300 dark:placeholder:text-slate-500"
      />

      {open && hasQuery && (
        <div className="absolute left-0 right-0 z-20 mt-1.5 max-h-96 overflow-y-auto rounded-xl border border-slate-200 bg-white p-2 shadow-lg dark:border-slate-700 dark:bg-slate-900">
          {loading && <p className="px-2 py-4 text-center text-xs text-slate-400 dark:text-slate-500">Searching…</p>}
          {!loading && !hasResults && <p className="px-2 py-4 text-center text-xs text-slate-400 dark:text-slate-500">No matches for &quot;{query}&quot;.</p>}
          {!loading && results.services.length > 0 && (
            <div className="mb-1">
              <p className="px-2 py-1 text-[11px] font-medium uppercase tracking-wide text-slate-400 dark:text-slate-500">Services</p>
              {results.services.map((s) => (
                <button
                  key={s.code}
                  type="button"
                  onMouseDown={() => goToService(s.name)}
                  className="flex w-full items-center justify-between rounded-lg px-2 py-1.5 text-left text-sm hover:bg-slate-50 dark:hover:bg-slate-800"
                >
                  <span className="text-slate-900 dark:text-slate-100">{s.name}</span>
                  <span className="text-xs text-slate-400 dark:text-slate-500">{formatPrice(s.priceCents)}</span>
                </button>
              ))}
            </div>
          )}
          {!loading && results.rentals.length > 0 && (
            <div>
              <p className="px-2 py-1 text-[11px] font-medium uppercase tracking-wide text-slate-400 dark:text-slate-500">Your Rentals</p>
              {results.rentals.map((r) => (
                <button
                  key={r.id}
                  type="button"
                  onMouseDown={() => goToRental(r.phoneNumber)}
                  className="flex w-full items-center justify-between rounded-lg px-2 py-1.5 text-left text-sm hover:bg-slate-50 dark:hover:bg-slate-800"
                >
                  <span className="text-slate-900 dark:text-slate-100">{r.serviceName}</span>
                  <span className="font-mono text-xs text-slate-400 dark:text-slate-500">+{r.phoneNumber}</span>
                </button>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
