/**
 * Static, server-renderable stand-in for LiveInboxDemo (see that file's
 * docstring — the real widget is client-only to avoid a hydration
 * mismatch). Same chrome, same row count, so nothing shifts/resizes once
 * the real widget takes over.
 */
export function LiveInboxSkeleton() {
  return (
    <div className="relative mx-auto w-full max-w-md overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-xl shadow-slate-200/60 dark:border-slate-700 dark:bg-slate-900">
      <div className="flex items-center justify-between border-b border-slate-100 px-4 py-3 dark:border-slate-800">
        <div className="flex items-center gap-2">
          <span className="h-2 w-2 rounded-full bg-slate-300 dark:bg-slate-600" />
          <span className="text-xs font-semibold tracking-wide text-slate-900 dark:text-slate-100">LIVE INBOX</span>
          <span className="text-xs text-slate-400 dark:text-slate-500">Real Physical SIMs</span>
        </div>
        <span className="text-[11px] font-medium text-slate-300 dark:text-slate-600">Simulate SMS</span>
      </div>

      <div className="grid grid-cols-[1fr_auto] gap-x-3 px-4 pt-2.5 text-[10px] font-medium uppercase tracking-wide text-slate-400 dark:text-slate-500">
        <span>Service</span>
        <span>Code</span>
      </div>

      <div className="divide-y divide-slate-50 px-2 pb-2 dark:divide-slate-800">
        {Array.from({ length: 5 }).map((_, i) => (
          <div key={i} className="flex items-center gap-3 px-2 py-2.5">
            <span className="h-[30px] w-[30px] shrink-0 rounded-xl bg-slate-100 dark:bg-slate-800" />
            <div className="min-w-0 flex-1 space-y-1.5">
              <span className="block h-3.5 w-24 rounded bg-slate-100 dark:bg-slate-800" />
              <span className="block h-3 w-32 rounded bg-slate-50 dark:bg-slate-800/60" />
            </div>
            <span className="h-7 w-20 shrink-0 rounded-lg bg-slate-50 dark:bg-slate-800" />
          </div>
        ))}
      </div>

      <div className="flex items-center justify-between border-t border-slate-100 bg-slate-50/60 px-4 py-2.5 text-[11px] text-slate-500 dark:border-slate-800 dark:bg-slate-800/60 dark:text-slate-400">
        <span>⚡ Avg delivery speed: 2.1 seconds</span>
        <span className="flex items-center gap-1 font-medium text-emerald-600 dark:text-emerald-400">
          <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" /> Auto-refresh: ON
        </span>
      </div>
    </div>
  );
}
