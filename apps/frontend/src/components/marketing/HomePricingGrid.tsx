'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { ChevronDownIcon, ChevronLeftIcon, ChevronRightIcon, SearchIcon } from '../icons';
import { ServiceAvatar } from './ServiceAvatar';
import { formatPrice } from '@/lib/format';

interface ServiceOption {
  code: string;
  name: string;
  category: string;
  priceCents: number;
}

// Only US numbers actually exist in the catalog today — this is a real,
// working dropdown, it just has one entry until more countries are sold.
const COUNTRIES = [{ code: 'US', flag: '🇺🇸', label: 'United States (+1)' }];

/** Homepage preview of the pricing grid — search + category filter, real services, links to the full /pricing page. */
export function HomePricingGrid({ services }: { services: ServiceOption[] }) {
  const [search, setSearch] = useState('');
  const [category, setCategory] = useState('');
  const [country, setCountry] = useState(COUNTRIES[0]);
  const [countryOpen, setCountryOpen] = useState(false);
  const countryRef = useRef<HTMLDivElement>(null);

  const scrollerRef = useRef<HTMLDivElement>(null);
  const [canScrollLeft, setCanScrollLeft] = useState(false);
  const [canScrollRight, setCanScrollRight] = useState(false);

  useEffect(() => {
    if (!countryOpen) return;
    const onClickOutside = (e: MouseEvent) => {
      if (countryRef.current && !countryRef.current.contains(e.target as Node)) setCountryOpen(false);
    };
    document.addEventListener('mousedown', onClickOutside);
    return () => document.removeEventListener('mousedown', onClickOutside);
  }, [countryOpen]);

  const updateScrollEdges = () => {
    const el = scrollerRef.current;
    if (!el) return;
    setCanScrollLeft(el.scrollLeft > 4);
    setCanScrollRight(el.scrollLeft + el.clientWidth < el.scrollWidth - 4);
  };

  useEffect(() => {
    updateScrollEdges();
  });

  const scrollByAmount = (dir: 1 | -1) => {
    scrollerRef.current?.scrollBy({ left: dir * 220, behavior: 'smooth' });
  };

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

  // A single 4x4 preview grid, no scrollbar — the full catalog lives on /pricing.
  const preview = filtered.slice(0, 16);

  return (
    <div className="mx-auto max-w-4xl">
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

        <div ref={countryRef} className="relative shrink-0">
          <button
            type="button"
            onClick={() => setCountryOpen((v) => !v)}
            aria-expanded={countryOpen}
            className="flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3.5 py-2.5 text-sm text-slate-600 shadow-sm hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-400 dark:hover:bg-slate-800"
          >
            <span>{country.flag}</span>
            <span>{country.label}</span>
            <ChevronDownIcon
              width={14}
              height={14}
              className={`text-slate-400 transition-transform dark:text-slate-500 ${countryOpen ? 'rotate-180' : ''}`}
            />
          </button>
          {countryOpen && (
            <div className="absolute right-0 z-10 mt-1.5 w-48 overflow-hidden rounded-lg border border-slate-200 bg-white py-1 shadow-lg dark:border-slate-700 dark:bg-slate-900">
              {COUNTRIES.map((c) => (
                <button
                  key={c.code}
                  type="button"
                  onClick={() => {
                    setCountry(c);
                    setCountryOpen(false);
                  }}
                  className={`flex w-full items-center gap-2 px-3 py-2 text-left text-sm hover:bg-slate-50 dark:hover:bg-slate-800 ${
                    c.code === country.code ? 'font-medium text-indigo-600 dark:text-indigo-400' : 'text-slate-600 dark:text-slate-400'
                  }`}
                >
                  <span>{c.flag}</span>
                  <span>{c.label}</span>
                </button>
              ))}
            </div>
          )}
        </div>
      </div>

      {categories.length > 1 && (
        <div className="relative mt-5">
          <div
            ref={scrollerRef}
            onScroll={updateScrollEdges}
            className={`flex flex-nowrap justify-start gap-2 overflow-x-auto transition-[padding] [-ms-overflow-style:none] [scrollbar-width:none] [&::-webkit-scrollbar]:hidden ${
              canScrollLeft ? 'pl-8' : ''
            } ${canScrollRight ? 'pr-8' : ''}`}
          >
            <button
              onClick={() => setCategory('')}
              className={`shrink-0 whitespace-nowrap rounded-full px-3.5 py-1.5 text-xs font-medium transition-colors ${
                category === '' ? 'bg-indigo-600 text-white' : 'bg-white text-slate-600 border border-slate-200 hover:bg-slate-50 dark:bg-slate-900 dark:text-slate-400 dark:border-slate-700 dark:hover:bg-slate-800'
              }`}
            >
              All Services ({services.length})
            </button>
            {categories.map((c) => (
              <button
                key={c}
                onClick={() => setCategory(c)}
                className={`shrink-0 whitespace-nowrap rounded-full px-3.5 py-1.5 text-xs font-medium transition-colors ${
                  category === c ? 'bg-indigo-600 text-white' : 'bg-white text-slate-600 border border-slate-200 hover:bg-slate-50 dark:bg-slate-900 dark:text-slate-400 dark:border-slate-700 dark:hover:bg-slate-800'
                }`}
              >
                {c}
              </button>
            ))}
          </div>
          {canScrollLeft && (
            <button
              type="button"
              onClick={() => scrollByAmount(-1)}
              aria-label="Scroll categories left"
              className="absolute left-0 top-1/2 z-10 flex h-6 w-6 -translate-y-1/2 items-center justify-center rounded-full border border-slate-200 bg-white text-slate-500 shadow-sm hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-400 dark:hover:bg-slate-800"
            >
              <ChevronLeftIcon width={13} height={13} />
            </button>
          )}
          {canScrollRight && (
            <button
              type="button"
              onClick={() => scrollByAmount(1)}
              aria-label="Scroll categories right"
              className="absolute right-0 top-1/2 z-10 flex h-6 w-6 -translate-y-1/2 items-center justify-center rounded-full border border-slate-200 bg-white text-slate-500 shadow-sm hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-400 dark:hover:bg-slate-800"
            >
              <ChevronRightIcon width={13} height={13} />
            </button>
          )}
        </div>
      )}

      <div className="mt-8 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {preview.map((s) => (
          <div
            key={s.code}
            className="flex items-center gap-3 rounded-xl border border-slate-200 bg-white p-3.5 shadow-sm transition-shadow hover:shadow-md dark:border-slate-700 dark:bg-slate-900"
          >
            <ServiceAvatar name={s.name} code={s.code} />
            <div className="min-w-0 flex-1">
              <p className="text-[10px] font-semibold uppercase tracking-wide text-slate-400 dark:text-slate-500">United States</p>
              <p className="truncate text-sm font-medium text-slate-900 dark:text-slate-100">{s.name}</p>
            </div>
            <span className="shrink-0 font-semibold tabular-nums text-indigo-600 dark:text-indigo-400">{formatPrice(s.priceCents)}</span>
          </div>
        ))}
        {preview.length === 0 && (
          <p className="col-span-full py-10 text-center text-sm text-slate-400 dark:text-slate-500">No services match &quot;{search}&quot;.</p>
        )}
      </div>

      <p className="mt-8 text-center">
        <Link href="/pricing" className="text-sm font-medium text-indigo-600 hover:underline dark:text-indigo-400">
          See full pricing →
        </Link>
      </p>
    </div>
  );
}
