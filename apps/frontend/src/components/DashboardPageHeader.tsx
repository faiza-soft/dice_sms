import type { ReactNode } from 'react';

/**
 * The `<h1> + subtitle (+ optional right-side action)` header used at the
 * top of every client and admin dashboard page — was hand-duplicated with
 * small, meaningless drift (mb-5 vs mb-6, mt-0.5 vs mt-1) across a dozen+
 * page components. Not for marketing pages — see marketing/PageHeader.tsx
 * for that dark, hero-style header instead.
 */
export function DashboardPageHeader({
  title,
  subtitle,
  action,
  className = 'mb-6',
}: {
  title: string;
  subtitle?: ReactNode;
  action?: ReactNode;
  className?: string;
}) {
  return (
    <div className={`flex shrink-0 flex-wrap items-start justify-between gap-4 ${className}`}>
      <div>
        <h1 className="text-2xl font-bold text-slate-900 dark:text-slate-100">{title}</h1>
        {subtitle && <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">{subtitle}</p>}
      </div>
      {action}
    </div>
  );
}
