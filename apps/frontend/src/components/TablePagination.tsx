const PAGE_SIZE_OPTIONS = [10, 25, 50];

interface TablePaginationProps {
  page: number;
  pageCount: number;
  totalItems: number;
  onPageChange: (page: number) => void;
  pageSize?: number;
  onPageSizeChange?: (pageSize: number) => void;
}

/**
 * Builds a windowed page-number list with '…' gaps — always shows page 1,
 * the last page, and up to 2 neighbors on each side of the current page, so
 * the row stays a fixed, reasonable width even with hundreds of pages.
 */
function pageWindow(page: number, pageCount: number): (number | '…')[] {
  const pages = new Set<number>([1, pageCount, page, page - 1, page - 2, page + 1, page + 2]);
  const sorted = [...pages].filter((p) => p >= 1 && p <= pageCount).sort((a, b) => a - b);

  const result: (number | '…')[] = [];
  let prev = 0;
  for (const p of sorted) {
    if (prev && p - prev > 1) result.push('…');
    result.push(p);
    prev = p;
  }
  return result;
}

export function TablePagination({
  page,
  pageCount,
  totalItems,
  onPageChange,
  pageSize,
  onPageSizeChange,
}: TablePaginationProps) {
  if (totalItems === 0) return null;

  const start = pageSize ? (page - 1) * pageSize + 1 : 1;
  const end = pageSize ? Math.min(page * pageSize, totalItems) : totalItems;

  return (
    <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 bg-white pt-3 text-sm">
      <span className="flex items-center gap-3 text-slate-500">
        Showing {start}–{end} of {totalItems} results
        {pageSize !== undefined && onPageSizeChange && (
          <label className="flex items-center gap-1.5 text-xs">
            Rows per page
            <select
              value={pageSize}
              onChange={(e) => onPageSizeChange(Number(e.target.value))}
              className="rounded-lg border border-slate-200 bg-white px-2 py-1 text-xs font-medium text-slate-700 focus:outline-none focus:ring-2 focus:ring-indigo-500/30"
            >
              {PAGE_SIZE_OPTIONS.map((size) => (
                <option key={size} value={size}>
                  {size}
                </option>
              ))}
            </select>
          </label>
        )}
      </span>
      <div className="flex items-center gap-1.5">
        <button
          onClick={() => onPageChange(page - 1)}
          disabled={page <= 1}
          className="rounded-lg border border-slate-200 px-3 py-1.5 font-medium text-slate-600 hover:bg-slate-50 disabled:opacity-40 disabled:hover:bg-transparent"
        >
          Previous
        </button>
        {pageWindow(page, pageCount).map((p, i) =>
          p === '…' ? (
            <span key={`gap-${i}`} className="px-1.5 text-slate-400">
              …
            </span>
          ) : (
            <button
              key={p}
              onClick={() => onPageChange(p)}
              aria-current={p === page ? 'page' : undefined}
              className={`h-9 min-w-9 rounded-lg px-2 font-medium transition-colors ${
                p === page ? 'bg-indigo-600 text-white' : 'border border-slate-200 text-slate-600 hover:bg-slate-50'
              }`}
            >
              {p}
            </button>
          ),
        )}
        <button
          onClick={() => onPageChange(page + 1)}
          disabled={page >= pageCount}
          className="rounded-lg border border-slate-200 px-3 py-1.5 font-medium text-slate-600 hover:bg-slate-50 disabled:opacity-40 disabled:hover:bg-transparent"
        >
          Next
        </button>
      </div>
    </div>
  );
}
