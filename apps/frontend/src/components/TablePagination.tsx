'use client';

import { useState } from 'react';
import { ChevronLeftIcon, ChevronRightIcon } from './icons';
import { PAGE_SIZE_OPTIONS } from '@/lib/rentalTabs';

interface TablePaginationProps {
  page: number;
  pageCount: number;
  totalItems: number;
  onPageChange: (page: number) => void;
  pageSize?: number;
  onPageSizeChange?: (pageSize: number) => void;
}

export function TablePagination({
  page,
  pageCount,
  totalItems,
  onPageChange,
  pageSize,
  onPageSizeChange,
}: TablePaginationProps) {
  // Typing a page number is a separate draft from the committed `page` prop
  // — it only navigates on Enter/blur, so a mid-edit input (e.g. clearing
  // the field to type "12") never fires a jump to page 0 first. Resetting
  // the draft when `page` changes elsewhere (Prev/Next, a new search) is
  // done during render — the React-recommended way to adjust state in
  // response to a prop change — rather than in an effect, which would
  // cause an extra render pass on every page change.
  const [prevPage, setPrevPage] = useState(page);
  const [pageInput, setPageInput] = useState(String(page));
  if (page !== prevPage) {
    setPrevPage(page);
    setPageInput(String(page));
  }

  if (totalItems === 0) return null;

  const start = pageSize ? (page - 1) * pageSize + 1 : 1;
  const end = pageSize ? Math.min(page * pageSize, totalItems) : totalItems;

  function commitPageInput() {
    const parsed = Math.round(Number(pageInput));
    const clamped = Number.isFinite(parsed) ? Math.min(Math.max(parsed, 1), pageCount) : page;
    setPageInput(String(clamped));
    if (clamped !== page) onPageChange(clamped);
  }

  return (
    <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 bg-white pt-3 text-sm dark:border-slate-800 dark:bg-slate-900">
      <span className="flex items-center gap-3 text-slate-500 dark:text-slate-400">
        Showing {start}–{end} of {totalItems} results
        {pageSize !== undefined && onPageSizeChange && (
          <label className="flex items-center gap-1.5 text-xs">
            Rows per page
            <select
              value={pageSize}
              onChange={(e) => onPageSizeChange(Number(e.target.value))}
              className="rounded-lg border border-slate-200 bg-white px-2 py-1 text-xs font-medium text-slate-700 focus:outline-none focus:ring-2 focus:ring-indigo-500/30 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300"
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
      <div className="flex items-center gap-2">
        <button
          onClick={() => onPageChange(page - 1)}
          disabled={page <= 1}
          aria-label="Previous page"
          className="flex h-9 w-9 items-center justify-center rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-50 disabled:opacity-40 disabled:hover:bg-transparent dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
        >
          <ChevronLeftIcon width={16} height={16} />
        </button>
        <span className="flex items-center gap-1.5 text-slate-500 dark:text-slate-400">
          <input
            type="number"
            inputMode="numeric"
            min={1}
            max={pageCount}
            value={pageInput}
            onChange={(e) => setPageInput(e.target.value)}
            onBlur={commitPageInput}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.preventDefault();
                commitPageInput();
              }
            }}
            aria-label="Page number"
            className="h-9 w-14 rounded-lg border border-slate-200 bg-white px-2 text-center font-medium text-slate-700 [appearance:textfield] focus:outline-none focus:ring-2 focus:ring-indigo-500/30 [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300"
          />
          <span>of {pageCount}</span>
        </span>
        <button
          onClick={() => onPageChange(page + 1)}
          disabled={page >= pageCount}
          aria-label="Next page"
          className="flex h-9 w-9 items-center justify-center rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-50 disabled:opacity-40 disabled:hover:bg-transparent dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
        >
          <ChevronRightIcon width={16} height={16} />
        </button>
      </div>
    </div>
  );
}
