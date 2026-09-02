'use client';

import { useMemo, useState } from 'react';
import Link from 'next/link';
import { SearchIcon } from '../icons';
import { ServiceAvatar } from './ServiceAvatar';
import { formatPrice } from '@/lib/format';

interface ServiceOption {
  code: string;
  name: string;
  priceCents: number;
}

// Simple local categorization (not a DB field — the Service model has no
// category column) so the filter tabs have something real to filter by,
// built only from services that actually exist in the catalog. Extend this
// map as new services are added; anything unmapped falls into "Other"
// rather than silently disappearing.
const CATEGORY_MAP: Record<string, string> = {
  wa: 'Messaging & Social',
  tg: 'Messaging & Social',
  fb: 'Messaging & Social',
  ig: 'Messaging & Social',
  paypal: 'Banking & Crypto',
  vm: 'Banking & Crypto',
  go: 'Tech & Email',
  gm: 'Tech & Email',
  craigslist: 'Shopping & Marketplace',
  az: 'Shopping & Marketplace',
  wm: 'Shopping & Marketplace',
};
function categoryFor(code: string): string {
  return CATEGORY_MAP[code] ?? 'Other';
}

/** Homepage preview of the pricing grid — search + category filter, real services, links to the full /pricing page. */
export function HomePricingGrid({ services }: { services: ServiceOption[] }) {
  const [search, setSearch] = useState('');
  const [category, setCategory] = useState('');

  const categories = useMemo(() => {
    const set = new Set(services.map((s) => categoryFor(s.code)));
    return Array.from(set).sort();
  }, [services]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return services.filter((s) => {
      const matchesQuery = !q || s.name.toLowerCase().includes(q) || s.code.toLowerCase().includes(q);
      const matchesCategory = !category || categoryFor(s.code) === category;
      return matchesQuery && matchesCategory;
    });
  }, [services, search, category]);

  return (
    <div className="mx-auto max-w-4xl">
      <div className="flex flex-col items-center gap-3 sm:flex-row sm:justify-between">
        <div className="relative w-full max-w-sm">
          <SearchIcon className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" width={16} height={16} />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Filter by service name..."
            className="w-full rounded-lg border border-slate-200 bg-white py-2.5 pl-9 pr-3 text-sm text-slate-900 placeholder:text-slate-400 shadow-sm focus:outline-none focus:ring-2 focus:ring-indigo-500/30"
          />
        </div>
        {/* Static, not a live selector — every number here is US-issued; there's
            no real per-country catalog to switch between yet. */}
        <span className="flex shrink-0 items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3.5 py-2.5 text-sm text-slate-600 shadow-sm">
          🇺🇸 United States
        </span>
      </div>

      {categories.length > 1 && (
        <div className="mt-5 flex flex-wrap justify-center gap-2">
          <button
            onClick={() => setCategory('')}
            className={`rounded-full px-3.5 py-1.5 text-xs font-medium transition-colors ${
              category === '' ? 'bg-indigo-600 text-white' : 'bg-white text-slate-600 border border-slate-200 hover:bg-slate-50'
            }`}
          >
            All Services ({services.length})
          </button>
          {categories.map((c) => (
            <button
              key={c}
              onClick={() => setCategory(c)}
              className={`rounded-full px-3.5 py-1.5 text-xs font-medium transition-colors ${
                category === c ? 'bg-indigo-600 text-white' : 'bg-white text-slate-600 border border-slate-200 hover:bg-slate-50'
              }`}
            >
              {c}
            </button>
          ))}
        </div>
      )}

      <div className="mt-8 grid max-h-[28rem] gap-3 overflow-y-auto pr-1 sm:grid-cols-2 lg:grid-cols-4">
        {filtered.map((s) => (
          <div
            key={s.code}
            className="flex items-center gap-3 rounded-xl border border-slate-200 bg-white p-3.5 shadow-sm transition-shadow hover:shadow-md"
          >
            <ServiceAvatar name={s.name} code={s.code} />
            <div className="min-w-0 flex-1">
              <p className="text-[10px] font-semibold uppercase tracking-wide text-slate-400">United States</p>
              <p className="truncate text-sm font-medium text-slate-900">{s.name}</p>
            </div>
            <span className="shrink-0 font-semibold tabular-nums text-indigo-600">{formatPrice(s.priceCents)}</span>
          </div>
        ))}
        {filtered.length === 0 && (
          <p className="col-span-full py-10 text-center text-sm text-slate-400">No services match &quot;{search}&quot;.</p>
        )}
      </div>

      <p className="mt-8 text-center">
        <Link href="/pricing" className="text-sm font-medium text-indigo-600 hover:underline">
          See full pricing →
        </Link>
      </p>
    </div>
  );
}
