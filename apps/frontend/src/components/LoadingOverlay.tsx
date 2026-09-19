/**
 * Spinner overlay shown while a table/list is refetching — was hand-
 * duplicated (identical markup) across every list page. Render inside a
 * `relative`-positioned container: `{loading && <LoadingOverlay />}`.
 */
export function LoadingOverlay() {
  return (
    <div className="absolute inset-0 z-20 flex items-center justify-center bg-white/60 dark:bg-slate-900/60">
      <div className="h-6 w-6 animate-spin rounded-full border-2 border-slate-200 border-t-indigo-600 dark:border-slate-700 dark:border-t-indigo-500" />
    </div>
  );
}
