'use client';

import { useEffect, useState } from 'react';

const TAG_STYLE: Record<string, string> = {
  GET: 'bg-emerald-500 text-white',
  EVENT: 'bg-violet-500 text-white',
  DOCS: 'bg-slate-400 text-white',
};

interface NavItem {
  id: string;
  label: string;
  tag: string;
}

/** Sidebar endpoint index with real scroll-spy active-highlighting (IntersectionObserver), not a hardcoded "first item" fake-active state. */
export function ApiSidebarNav({ items }: { items: NavItem[] }) {
  const [activeId, setActiveId] = useState(items[0]?.id);

  useEffect(() => {
    const sections = items.map((i) => document.getElementById(i.id)).filter((el): el is HTMLElement => el !== null);
    if (sections.length === 0) return;

    const observer = new IntersectionObserver(
      (entries) => {
        const visible = entries.filter((e) => e.isIntersecting).sort((a, b) => a.boundingClientRect.top - b.boundingClientRect.top);
        if (visible[0]) setActiveId(visible[0].target.id);
      },
      { rootMargin: '-96px 0px -70% 0px', threshold: 0 },
    );
    sections.forEach((s) => observer.observe(s));
    return () => observer.disconnect();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <nav className="py-1.5">
      {items.map((item) => {
        const active = item.id === activeId;
        return (
          <a
            key={item.id}
            href={`#${item.id}`}
            className={`mx-1.5 my-0.5 flex items-center justify-between gap-2 rounded-lg px-3 py-2 text-sm transition-colors ${
              active ? 'bg-indigo-600 text-white' : 'text-slate-600 hover:bg-slate-50 dark:text-slate-400 dark:hover:bg-slate-800'
            }`}
          >
            <span className="truncate">{item.label}</span>
            <span
              className={`shrink-0 rounded px-1.5 py-0.5 text-[10px] font-bold ${
                active ? 'bg-white/20 text-white' : (TAG_STYLE[item.tag] ?? 'bg-slate-200 text-slate-500 dark:bg-slate-700 dark:text-slate-400')
              }`}
            >
              {item.tag}
            </span>
          </a>
        );
      })}
    </nav>
  );
}
