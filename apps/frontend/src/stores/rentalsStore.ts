import type { Rental } from '@/lib/dashboardFormat';
import { createPollingStore } from './createPollingStore';

const POLL_MS = 3000;

/**
 * Single source of truth for the rental list. Before this, the sidebar's
 * active-rentals badge, the dashboard stats panel, and the active-rentals
 * table each ran their own independent poll of GET /api/rentals. Now
 * there's one store; `useRentalsPolling()` keeps exactly one interval
 * alive for as long as anything on the page needs it.
 */
export const { useStore: useRentalsStore, usePolling: useRentalsPolling } =
  createPollingStore<{ rentals: Rental[] }, Rental[]>({
    endpoint: '/api/rentals',
    intervalMs: POLL_MS,
    initialState: { rentals: [] },
    select: (rentals) => ({ rentals }),
  });
