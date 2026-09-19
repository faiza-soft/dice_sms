import type { ComponentType } from 'react';
import type { IconProps } from '../icons';

interface AdminEmptyStateProps {
  icon: ComponentType<IconProps>;
  title: string;
  body: string;
}

export function AdminEmptyState({ icon: Icon, title, body }: AdminEmptyStateProps) {
  return (
    <div className="flex flex-col items-center rounded-2xl border border-dashed border-slate-300 bg-white px-6 py-16 text-center dark:border-slate-700 dark:bg-slate-900">
      <span className="flex h-14 w-14 items-center justify-center rounded-2xl bg-indigo-50 text-indigo-600 dark:bg-indigo-500/10 dark:text-indigo-400">
        <Icon width={26} height={26} />
      </span>
      <span className="mt-5 inline-flex items-center rounded-full bg-amber-50 px-2.5 py-1 text-xs font-medium text-amber-700 dark:bg-amber-500/10 dark:text-amber-400">
        Coming in a future update
      </span>
      <h2 className="mt-3 text-lg font-semibold text-slate-900 dark:text-slate-100">{title}</h2>
      <p className="mt-2 max-w-md text-sm text-slate-500 dark:text-slate-400">{body}</p>
    </div>
  );
}
