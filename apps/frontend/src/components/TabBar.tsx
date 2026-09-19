interface TabBarItem {
  key: string;
  label: string;
  /** Omit to render a plain tab with no count badge. */
  count?: number;
}

/**
 * Filter-tab row with count badges, used on every list page that splits its
 * table by status/type (Rentals, Wallet, ...). Rentals and Wallet had each
 * grown their own visual style for the same idea (pill vs. underline) —
 * unified on the pill style here so both read as the same control.
 */
export function TabBar({ tabs, active, onChange }: { tabs: TabBarItem[]; active: string; onChange: (key: string) => void }) {
  return (
    <div className="flex flex-wrap items-center gap-1">
      {tabs.map((t) => (
        <button
          key={t.key}
          onClick={() => onChange(t.key)}
          className={`flex items-center gap-1.5 rounded-lg px-3 py-2 text-sm font-medium transition-colors ${
            active === t.key
              ? 'bg-indigo-50 text-indigo-600 dark:bg-indigo-500/10 dark:text-indigo-400'
              : 'text-slate-500 hover:bg-slate-50 hover:text-slate-800 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-slate-200'
          }`}
        >
          {t.label}
          {t.count !== undefined && (
            <span
              className={`rounded-full px-1.5 py-0.5 text-xs ${
                active === t.key
                  ? 'bg-indigo-100 text-indigo-600 dark:bg-indigo-500/20 dark:text-indigo-400'
                  : 'bg-slate-100 text-slate-500 dark:bg-slate-800 dark:text-slate-400'
              }`}
            >
              {t.count}
            </span>
          )}
        </button>
      ))}
    </div>
  );
}
