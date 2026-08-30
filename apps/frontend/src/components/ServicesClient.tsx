'use client';

import { useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import { ClockIcon, MessageSquareIcon, PlusIcon, SearchIcon } from './icons';
import { formatPrice } from '@/lib/format';
import { useRentalsStore } from '@/stores/rentalsStore';

export interface FullServiceOption {
  code: string;
  name: string;
  priceCents: number;
  ltrDailyPriceCents: number | null;
  multipleSms: boolean;
  rentMinutes: number;
}

export function ServicesClient({ initialServices }: { initialServices: FullServiceOption[] }) {
  const router = useRouter();
  const [query, setQuery] = useState('');
  const [rentingCode, setRentingCode] = useState<string | null>(null);
  const [errors, setErrors] = useState<Record<string, string>>({});

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return initialServices;
    return initialServices.filter((s) => s.name.toLowerCase().includes(q));
  }, [initialServices, query]);

  async function handleRent(service: FullServiceOption) {
    setErrors((e) => ({ ...e, [service.code]: '' }));
    setRentingCode(service.code);
    try {
      const res = await fetch('/api/rentals', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ serviceCode: service.code }),
      });
      const data = await res.json();
      if (!res.ok) {
        setErrors((e) => ({ ...e, [service.code]: data.message ?? 'Could not rent a number right now.' }));
        return;
      }
      useRentalsStore.getState().refresh();
      router.push('/rentals');
    } finally {
      setRentingCode(null);
    }
  }

  return (
    <div>
      <div className="mb-6 flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Services</h1>
          <p className="mt-1 text-sm text-slate-500">Browse every supported platform and rent a number instantly.</p>
        </div>
        <div className="relative w-64">
          <SearchIcon width={14} height={14} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
          <input
            type="text"
            placeholder="Search a service..."
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            className="w-full rounded-lg border border-slate-200 bg-white py-2 pl-9 pr-3 text-sm text-slate-700 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-indigo-500/30"
          />
        </div>
      </div>

      {filtered.length === 0 ? (
        <div className="rounded-2xl border border-slate-200 bg-white p-10 text-center shadow-sm">
          <p className="text-sm text-slate-400">{initialServices.length === 0 ? 'No services available right now.' : `No services match "${query}".`}</p>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {filtered.map((s) => (
            <div key={s.code} className="flex flex-col rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
              <h2 className="text-base font-semibold text-slate-900">{s.name}</h2>

              <dl className="mt-3 space-y-2 text-sm">
                <div className="flex items-center justify-between">
                  <dt className="flex items-center gap-1.5 text-slate-500">
                    <ClockIcon width={13} height={13} /> Rental Window
                  </dt>
                  <dd className="font-medium text-slate-700">{s.rentMinutes} min</dd>
                </div>
                {s.multipleSms && (
                  <div className="flex items-center justify-between">
                    <dt className="flex items-center gap-1.5 text-slate-500">
                      <MessageSquareIcon width={13} height={13} /> Multiple codes
                    </dt>
                    <dd className="font-medium text-emerald-600">Supported</dd>
                  </div>
                )}
                {s.ltrDailyPriceCents !== null && (
                  <div className="flex items-center justify-between">
                    <dt className="text-slate-500">Long-term (daily)</dt>
                    <dd className="font-medium text-slate-700">{formatPrice(s.ltrDailyPriceCents)}</dd>
                  </div>
                )}
              </dl>

              {errors[s.code] && <p className="mt-2 text-xs text-rose-600">{errors[s.code]}</p>}

              <div className="mt-4 flex items-center justify-between border-t border-slate-100 pt-3">
                <div>
                  <p className="text-xs text-slate-400">Starts from</p>
                  <p className="text-lg font-bold text-indigo-600">{formatPrice(s.priceCents)}</p>
                </div>
                <button
                  onClick={() => handleRent(s)}
                  disabled={rentingCode === s.code}
                  className="flex items-center gap-1.5 rounded-lg bg-indigo-600 px-3.5 py-2 text-sm font-medium text-white hover:bg-indigo-500 disabled:opacity-50"
                >
                  <PlusIcon width={14} height={14} /> {rentingCode === s.code ? 'Renting…' : 'Rent'}
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
