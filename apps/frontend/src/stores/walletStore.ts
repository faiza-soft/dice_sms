import { useEffect } from 'react';
import { create } from 'zustand';
import type { Transaction } from '@/lib/dashboardFormat';

interface WalletStoreState {
  balanceCents: number | null;
  transactions: Transaction[];
  hydrate: (data: { balanceCents: number; transactions: Transaction[] }) => void;
  refresh: () => Promise<void>;
}

/**
 * Single source of truth for wallet data. Before this, TopBar, the
 * dashboard stats panel, and the recent-activity panel each ran their own
 * independent poll of GET /api/wallet — three network calls a page for the
 * same data. Now there's one store; `useWalletPolling()` (below) keeps
 * exactly one interval alive for as long as anything on the page needs it.
 */
export const useWalletStore = create<WalletStoreState>((set) => ({
  balanceCents: null,
  transactions: [],
  hydrate: (data) => set({ balanceCents: data.balanceCents, transactions: data.transactions }),
  refresh: async () => {
    try {
      const res = await fetch('/api/wallet', { cache: 'no-store' });
      if (res.ok) {
        const data = await res.json();
        set({ balanceCents: data.balanceCents, transactions: data.transactions });
      }
    } catch {
      // transient network error — keep the last known values on screen
    }
  },
}));

const POLL_MS = 10000;
let subscriberCount = 0;
let intervalHandle: ReturnType<typeof setInterval> | null = null;

/**
 * Call once per component that needs live wallet data (in addition to
 * reading `useWalletStore()`). Starts the shared poll on the first
 * subscriber, stops it once the last one unmounts.
 */
export function useWalletPolling() {
  useEffect(() => {
    subscriberCount += 1;
    if (subscriberCount === 1) {
      intervalHandle = setInterval(() => useWalletStore.getState().refresh(), POLL_MS);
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
