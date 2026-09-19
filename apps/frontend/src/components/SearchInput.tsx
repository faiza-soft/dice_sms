'use client';

import { SearchIcon, XIcon } from './icons';

interface SearchInputProps {
  value: string;
  onChange: (value: string) => void;
  placeholder: string;
  /** Tailwind width class for the wrapper — defaults to the size used across every list page. */
  className?: string;
  /** Submit-based search (Enter to search, matches every list page in the app, including Services — real server-side search, not client-side filtering of a preloaded list). Omit only for genuine instant client-side filtering, if a page ever needs it. */
  onSubmit?: (e: React.FormEvent) => void;
  /** Shows the clear ("x") button when `value` is non-empty. Only meaningful alongside `onSubmit` — instant-filter mode clears by just backspacing. */
  onClear?: () => void;
}

/**
 * The icon-in-input search box used on every list page (admin and client
 * dashboards alike) — was hand-duplicated across a dozen+ components with
 * identical markup. No separate "Search" button: Enter submits, matching
 * this app's established search pattern.
 */
export function SearchInput({ value, onChange, placeholder, className = 'w-64', onSubmit, onClear }: SearchInputProps) {
  const inner = (
    <>
      <SearchIcon width={14} height={14} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 dark:text-slate-500" />
      <input
        type="text"
        placeholder={placeholder}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className={`w-full rounded-lg border border-slate-200 bg-slate-50 py-2 text-xs text-slate-700 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-indigo-500/30 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300 dark:placeholder:text-slate-500 ${
          onClear ? 'pl-8 pr-7' : 'pl-8 pr-3'
        }`}
      />
      {onClear && value && (
        <button
          type="button"
          onClick={onClear}
          aria-label="Clear search"
          className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 dark:text-slate-500 dark:hover:text-slate-300"
        >
          <XIcon width={13} height={13} />
        </button>
      )}
    </>
  );

  if (onSubmit) {
    return (
      <form onSubmit={onSubmit} className={`relative ${className}`}>
        {inner}
      </form>
    );
  }
  return <div className={`relative ${className}`}>{inner}</div>;
}
