/**
 * Single source of truth for the Rentals page's Long-term/Short-term tabs —
 * shared by the server component (rentals/page.tsx, for the SSR-matching
 * initial fetch) and the client component (RentalsClient.tsx, for tab
 * clicks + URL sync) so the tab→isLtr mapping is never duplicated or
 * allowed to drift.
 *
 * Backed by the real Rental.isLtr flag, not an invented category — "long"
 * means an LTR (auto-renewing, daily-priced) rental, "short" means an
 * ordinary one-off rental.
 */
export interface TermTab {
  key: string;
  label: string;
  isLtr: boolean;
}

export const TERM_TABS: TermTab[] = [
  { key: 'short', label: 'Short-term rentals', isLtr: false },
  { key: 'long', label: 'Long-term rentals', isLtr: true },
];

// Short-term (one-off) rentals are what most users have most of — LTR is an
// opt-in feature — so that's the tab someone lands on by default.
export const DEFAULT_TAB_KEY = 'short';
export const PAGE_SIZES = [10, 25, 50] as const;
export const DEFAULT_PAGE_SIZE = 20;

/**
 * Rows-per-page choices offered by TablePagination's selector. Defined here
 * (a plain module) rather than in TablePagination.tsx itself — that file is
 * 'use client', and a server component importing a plain value from a
 * client module doesn't get the real array across the RSC boundary.
 */
export const PAGE_SIZE_OPTIONS = [20, 40, 50];

export function findTab(key: string | undefined): TermTab {
  return TERM_TABS.find((t) => t.key === key) ?? TERM_TABS[0];
}

/** Builds the exact query string /rentals/history expects, from URL-shaped filter values. */
export function buildHistoryQuery({
  tabKey,
  page,
  limit,
  search,
  country,
}: {
  tabKey: string;
  page: number;
  limit: number;
  search: string;
  country: string;
}) {
  const params = new URLSearchParams({ page: String(page), limit: String(limit) });
  if (search) params.set('search', search);
  if (country) params.set('country', country);
  params.set('type', findTab(tabKey).isLtr ? 'long' : 'short');
  return params;
}
