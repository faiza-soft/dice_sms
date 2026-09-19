import type { ReactNode } from 'react';
import Link from 'next/link';

const ACCENT_STYLES = {
  indigo: 'bg-indigo-50 text-indigo-600 dark:bg-indigo-500/10 dark:text-indigo-400',
  emerald: 'bg-emerald-50 text-emerald-600 dark:bg-emerald-500/10 dark:text-emerald-400',
  sky: 'bg-sky-50 text-sky-600 dark:bg-sky-500/10 dark:text-sky-400',
  amber: 'bg-amber-50 text-amber-600 dark:bg-amber-500/10 dark:text-amber-400',
} as const;

interface StatCardProps {
  label: string;
  value: string;
  subtext?: string;
  subtextTone?: 'neutral' | 'positive';
  icon: ReactNode;
  /** Icon-badge color — defaults to indigo (the existing behavior for every pre-existing caller). */
  accent?: keyof typeof ACCENT_STYLES;
  /** Wraps the card in a link (e.g. a "Pending Suggestions" count linking to the filtered list) — plain div when omitted. */
  href?: string;
}

export function StatCard({ label, value, subtext, subtextTone = 'neutral', icon, accent = 'indigo', href }: StatCardProps) {
  const content = (
    <>
      <div className="flex items-start justify-between">
        <p className="text-sm text-slate-500 dark:text-slate-400">{label}</p>
        <span className={`rounded-lg p-2 ${ACCENT_STYLES[accent]}`}>{icon}</span>
      </div>
      <p className="mt-3 text-3xl font-bold tabular-nums text-slate-900 dark:text-slate-100">{value}</p>
      {subtext && (
        <p
          className={`mt-1 text-xs ${
            subtextTone === 'positive' ? 'text-emerald-600 dark:text-emerald-400' : 'text-slate-400 dark:text-slate-500'
          }`}
        >
          {subtext}
        </p>
      )}
    </>
  );

  if (href) {
    return (
      <Link
        href={href}
        className="block rounded-2xl border border-slate-200 bg-white p-5 shadow-sm transition-shadow hover:shadow-md dark:border-slate-800 dark:bg-slate-900"
      >
        {content}
      </Link>
    );
  }
  return (
    <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900">
      {content}
    </div>
  );
}
