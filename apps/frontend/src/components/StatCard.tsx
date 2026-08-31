import type { ReactNode } from 'react';
import Link from 'next/link';

interface StatCardProps {
  label: string;
  value: string;
  subtext?: string;
  subtextTone?: 'neutral' | 'positive';
  icon: ReactNode;
  /** Wraps the card in a link (e.g. a "Pending Suggestions" count linking to the filtered list) — plain div when omitted. */
  href?: string;
}

export function StatCard({ label, value, subtext, subtextTone = 'neutral', icon, href }: StatCardProps) {
  const content = (
    <>
      <div className="flex items-start justify-between">
        <p className="text-sm text-slate-500">{label}</p>
        <span className="rounded-lg bg-indigo-50 p-2 text-indigo-600">{icon}</span>
      </div>
      <p className="mt-3 text-3xl font-bold tabular-nums text-slate-900">{value}</p>
      {subtext && (
        <p className={`mt-1 text-xs ${subtextTone === 'positive' ? 'text-emerald-600' : 'text-slate-400'}`}>
          {subtext}
        </p>
      )}
    </>
  );

  if (href) {
    return (
      <Link href={href} className="block rounded-2xl border border-slate-200 bg-white p-5 shadow-sm transition-shadow hover:shadow-md">
        {content}
      </Link>
    );
  }
  return <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">{content}</div>;
}
