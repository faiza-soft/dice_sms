'use client';

import { useEffect, useRef, useState } from 'react';
import { CheckIcon, ChevronLeftIcon, ChevronRightIcon, LayersIcon, LockIcon, ShieldIcon } from '../icons';

const FACTS = [
  {
    icon: ShieldIcon,
    title: 'No code, no charge',
    body: 'Your balance is only debited the moment a code actually arrives.',
    badge: 'bg-orange-50 text-orange-500 dark:bg-orange-500/10 dark:text-orange-400',
  },
  {
    icon: LayersIcon,
    title: 'Multi-provider failover',
    body: 'One upstream provider having issues never takes the whole platform down.',
    badge: 'bg-emerald-50 text-emerald-600 dark:bg-emerald-500/10 dark:text-emerald-400',
  },
  {
    icon: LockIcon,
    title: 'Your number stays private',
    body: 'Your real phone number never touches a signup form again.',
    badge: 'bg-pink-50 text-pink-500 dark:bg-pink-500/10 dark:text-pink-400',
  },
];

/**
 * Same card-row shape as the reference's "What Our Customers Say" carousel
 * (avatar-style badge, bold name-line, small tag, quote-style body, edge
 * scroll arrows) — but built as an always-single-row horizontal scroller
 * like the pricing category row, and filled with real facts instead of
 * invented reviewer names/quotes/ratings.
 */
export function WhyTrustRow() {
  const scrollerRef = useRef<HTMLDivElement>(null);
  const [canScrollLeft, setCanScrollLeft] = useState(false);
  const [canScrollRight, setCanScrollRight] = useState(false);

  const updateScrollEdges = () => {
    const el = scrollerRef.current;
    if (!el) return;
    setCanScrollLeft(el.scrollLeft > 4);
    setCanScrollRight(el.scrollLeft + el.clientWidth < el.scrollWidth - 4);
  };

  useEffect(() => {
    updateScrollEdges();
    window.addEventListener('resize', updateScrollEdges);
    return () => window.removeEventListener('resize', updateScrollEdges);
  }, []);

  const scrollByAmount = (dir: 1 | -1) => {
    scrollerRef.current?.scrollBy({ left: dir * 300, behavior: 'smooth' });
  };

  return (
    <div className="relative mt-10">
      {canScrollLeft && (
        <button
          type="button"
          onClick={() => scrollByAmount(-1)}
          aria-label="Scroll left"
          className="absolute left-0 top-1/2 z-10 flex h-7 w-7 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full border border-slate-200 bg-white text-slate-500 shadow-sm hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-400 dark:hover:bg-slate-800"
        >
          <ChevronLeftIcon width={14} height={14} />
        </button>
      )}
      <div
        ref={scrollerRef}
        onScroll={updateScrollEdges}
        className="flex flex-nowrap gap-5 overflow-x-auto scroll-smooth px-1 [-ms-overflow-style:none] [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
      >
        {FACTS.map((c) => (
          <div key={c.title} className="w-72 shrink-0 rounded-2xl border border-slate-200 bg-white p-5 text-left shadow-sm dark:border-slate-700 dark:bg-slate-900">
            <div className="flex items-center gap-3">
              <span className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-full ${c.badge}`}>
                <c.icon width={18} height={18} />
              </span>
              <div className="min-w-0">
                <h3 className="font-semibold text-slate-900 dark:text-slate-100">{c.title}</h3>
                <span className="inline-flex items-center gap-1 text-xs font-medium text-emerald-600 dark:text-emerald-400">
                  <CheckIcon width={12} height={12} /> Verified, not a promise
                </span>
              </div>
            </div>
            <p className="mt-3 text-sm text-slate-500 dark:text-slate-400">{c.body}</p>
          </div>
        ))}
      </div>
      {canScrollRight && (
        <button
          type="button"
          onClick={() => scrollByAmount(1)}
          aria-label="Scroll right"
          className="absolute right-0 top-1/2 z-10 flex h-7 w-7 -translate-y-1/2 translate-x-1/2 items-center justify-center rounded-full border border-slate-200 bg-white text-slate-500 shadow-sm hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-400 dark:hover:bg-slate-800"
        >
          <ChevronRightIcon width={14} height={14} />
        </button>
      )}
    </div>
  );
}
