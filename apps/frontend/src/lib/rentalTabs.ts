/**
 * Single source of truth for the Rentals page's status tabs — shared by the
 * server component (rentals/page.tsx, for the SSR-matching initial fetch)
 * and the client component (RentalsClient.tsx, for tab clicks + URL sync)
 * so the tab→status mapping is never duplicated or allowed to drift.
 *
 * Maps onto the real RentalStatus enum — "Active" means "has a code and is
 * waiting to be acknowledged" (RECEIVED), not "still polling" (that's the
 * separate "Waiting" tab). "Failed & Expired" combines the two
 * terminal-without-a-code outcomes since neither charged the user.
 */
export interface StatusTab {
  key: string;
  label: string;
  statuses: string[];
}

export const STATUS_TABS: StatusTab[] = [
  { key: 'all', label: 'All Rentals', statuses: [] },
  { key: 'active', label: 'Active', statuses: ['RECEIVED'] },
  { key: 'waiting', label: 'Waiting', statuses: ['WAITING'] },
  { key: 'completed', label: 'Completed', statuses: ['FINISHED'] },
  { key: 'failed', label: 'Failed & Expired', statuses: ['CANCELLED', 'EXPIRED'] },
];

/** Real counts per tab, from the backend's groupBy — never invented client-side. */
export interface StatusCounts {
  all: number;
  active: number;
  waiting: number;
  completed: number;
  failed: number;
}

export const EMPTY_STATUS_COUNTS: StatusCounts = { all: 0, active: 0, waiting: 0, completed: 0, failed: 0 };

export const DEFAULT_TAB_KEY = 'all';
export const PAGE_SIZES = [10, 25, 50] as const;
export const DEFAULT_PAGE_SIZE = 10;

export function findTab(key: string | undefined): StatusTab {
  return STATUS_TABS.find((t) => t.key === key) ?? STATUS_TABS[0];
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
  const statuses = findTab(tabKey).statuses;
  if (statuses.length > 0) params.set('status', statuses.join(','));
  return params;
}
