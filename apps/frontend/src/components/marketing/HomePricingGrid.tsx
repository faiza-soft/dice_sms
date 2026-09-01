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

/** Homepage preview of the pricing grid — same search-then-filter pattern as the full /pricing page's PricingTable, just card-shaped instead of a table row. */
export function HomePricingGrid({ services }: { services: ServiceOption[] }) {
  const [search, setSearch] = useState('');

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return services;
    return services.filter((s) => s.name.toLowerCase().includes(q) || s.code.toLowerCase().includes(q));
  }, [services, search]);

  return (
    <div className="mx-auto max-w-4xl">
      <div className="relative mx-auto max-w-md">
        <SearchIcon className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-500" width={16} height={16} />
        <input
          type="text"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Filter by service name..."
          className="w-full rounded-lg border border-white/10 bg-white/5 py-2.5 pl-9 pr-3 text-sm text-slate-200 placeholder:text-slate-500 backdrop-blur-sm focus:outline-none focus:ring-2 focus:ring-cyan-500/30"
        />
      </div>

      <div className="mt-8 grid max-h-[28rem] gap-3 overflow-y-auto pr-1 sm:grid-cols-2 lg:grid-cols-3">
        {filtered.map((s) => (
          <div
            key={s.code}
            className="flex items-center gap-3 rounded-xl border border-white/10 bg-white/5 p-3.5 shadow-sm transition-colors hover:border-cyan-400/30 hover:bg-white/10"
          >
            <ServiceAvatar name={s.name} code={s.code} />
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-medium text-slate-100">{s.name}</p>
              <p className="text-xs text-slate-500">Pay only on success</p>
            </div>
            <span className="shrink-0 font-semibold tabular-nums text-cyan-300">{formatPrice(s.priceCents)}</span>
          </div>
        ))}
        {filtered.length === 0 && (
          <p className="col-span-full py-10 text-center text-sm text-slate-500">No services match &quot;{search}&quot;.</p>
        )}
      </div>

      <p className="mt-8 text-center">
        <Link href="/pricing" className="text-sm font-medium text-cyan-400 hover:underline">
          See full pricing →
        </Link>
      </p>
    </div>
  );
}
