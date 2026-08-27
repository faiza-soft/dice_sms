import { useEffect } from 'react';
import { create } from 'zustand';
import type { Rental } from '@/lib/dashboardFormat';

interface RentalsStoreState {
  rentals: Rental[];
  hydrate: (rentals: Rental[]) => void;
  refresh: () => Promise<void>;
}

/**
 * Single source of truth for the rental list. Before this, the sidebar's
 * active-rentals badge, the dashboard stats panel, and the active-rentals
 * table each ran their own independent poll of GET /api/rentals. Now
 * there's one store; `useRentalsPolling()` keeps exactly one interval
 * alive for as long as anything on the page needs it.
 */
export const useRentalsStore = create<RentalsStoreState>((set) => ({
  rentals: [],
  hydrate: (rentals) => set({ rentals }),
  refresh: async () => {
    try {
      const res = await fetch('/api/rentals', { cache: 'no-store' });
      if (res.ok) set({ rentals: await res.json() });
    } catch {
      // transient network error — keep the last known list on screen
    }
  },
}));

const POLL_MS = 3000;
let subscriberCount = 0;
let intervalHandle: ReturnType<typeof setInterval> | null = null;

/** Call once per component that needs live rentals data (in addition to reading `useRentalsStore()`). */
export function useRentalsPolling() {
  useEffect(() => {
    subscriberCount += 1;
    if (subscriberCount === 1) {
      intervalHandle = setInterval(() => useRentalsStore.getState().refresh(), POLL_MS);
    }
    return () => {
      subscriberCount -= 1;
      if (subscriberCount === 0 && intervalHandle) {
        clearInterval(intervalHandle);
        intervalHandle = null;
      }
    };
  }, []);
}
