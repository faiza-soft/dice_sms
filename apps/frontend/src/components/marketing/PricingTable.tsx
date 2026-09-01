'use client';

import { useMemo, useState } from 'react';
import { SearchIcon } from '../icons';
import { formatPrice } from '@/lib/format';

interface ServiceOption {
  code: string;
  name: string;
  priceCents: number;
  ltrDailyPriceCents: number | null;
  rentMinutes: number;
}

export function PricingTable({ services, initialQuery = '' }: { services: ServiceOption[]; initialQuery?: string }) {
  const [search, setSearch] = useState(initialQuery);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return services;
    return services.filter((s) => s.name.toLowerCase().includes(q) || s.code.toLowerCase().includes(q));
  }, [services, search]);

  return (
    <div className="rounded-2xl border border-white/10 bg-white/5 p-5 shadow-lg shadow-black/20 backdrop-blur-sm">
      <div className="relative mb-4">
        <SearchIcon className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-500" width={16} height={16} />
        <input
          type="text"
          placeholder="Search a service..."
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          className="w-full rounded-lg border border-white/10 bg-white/5 py-2.5 pl-9 pr-3 text-sm text-slate-200 placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-cyan-500/30"
        />
      </div>

      <div className="max-h-[28rem] overflow-y-auto overflow-x-auto">
        <table className="w-full text-sm">
          <thead className="sticky top-0 bg-slate-950 text-left text-xs uppercase tracking-wide text-slate-500">
            <tr>
              <th className="pb-2 font-medium">Service</th>
              <th className="pb-2 font-medium">Rental</th>
              <th className="pb-2 font-medium text-right">Price</th>
            </tr>
          </thead>
          <tbody>
            {filtered.map((s) => (
              <tr key={s.code} className="border-t border-white/5 hover:bg-white/5">
                <td className="py-2.5 font-medium text-slate-100">{s.name}</td>
                <td className="py-2.5 text-slate-400">
                  {s.rentMinutes}min
                  {s.ltrDailyPriceCents != null && (
                    <span className="ml-2 rounded-full bg-cyan-500/10 px-2 py-0.5 text-[11px] font-medium text-cyan-300">
                      LTR {formatPrice(s.ltrDailyPriceCents)}/day
                    </span>
                  )}
                </td>
                <td className="py-2.5 text-right font-semibold tabular-nums text-slate-100">{formatPrice(s.priceCents)}</td>
              </tr>
            ))}
          </tbody>
        </table>
        {filtered.length === 0 && <p className="py-10 text-center text-sm text-slate-500">No services match &quot;{search}&quot;.</p>}
      </div>
    </div>
  );
}
