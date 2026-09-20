'use client';

import { useState } from 'react';
import { ChevronDownIcon } from '../icons';

interface FaqItem {
  q: string;
  a: string;
}

export function FaqAccordion({ items, dark = false }: { items: FaqItem[]; dark?: boolean }) {
  const [openIndex, setOpenIndex] = useState<number | null>(0);

  return (
    <div
      className={
        dark
          ? 'divide-y divide-white/10 rounded-2xl border border-white/10 bg-slate-900/60 shadow-sm backdrop-blur-sm'
          : 'divide-y divide-slate-200 rounded-2xl border border-slate-200 bg-white shadow-sm dark:divide-slate-700 dark:border-slate-700 dark:bg-slate-900'
      }
    >
      {items.map((item, i) => {
        const open = openIndex === i;
        return (
          <div key={item.q}>
            <button
              type="button"
              onClick={() => setOpenIndex(open ? null : i)}
              aria-expanded={open}
              className={`flex w-full items-center justify-between gap-4 px-5 py-4 text-left focus-visible:outline-none focus-visible:ring-2 ${
                dark ? 'focus-visible:ring-cyan-400/40' : 'focus-visible:ring-indigo-500/40'
              }`}
            >
              <span className={`font-medium ${dark ? 'text-slate-100' : 'text-slate-900 dark:text-slate-100'}`}>{item.q}</span>
              <ChevronDownIcon
                width={18}
                height={18}
                className={`shrink-0 transition-transform duration-300 ${dark ? 'text-slate-500' : 'text-slate-400 dark:text-slate-500'} ${open ? 'rotate-180' : ''}`}
              />
            </button>
            <div
              className={`grid overflow-hidden transition-all duration-300 ease-out ${
                open ? 'grid-rows-[1fr] opacity-100' : 'grid-rows-[0fr] opacity-0'
              }`}
            >
              <div className="overflow-hidden">
                <p className={`px-5 pb-4 text-sm ${dark ? 'text-slate-400' : 'text-slate-500 dark:text-slate-400'}`}>{item.a}</p>
              </div>
            </div>
          </div>
        );
      })}
    </div>
  );
}
