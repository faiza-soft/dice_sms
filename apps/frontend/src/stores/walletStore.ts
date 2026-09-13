import type { Transaction } from '@/lib/dashboardFormat';
import { createPollingStore } from './createPollingStore';

interface WalletStoreState {
  balanceCents: number | null;
  transactions: Transaction[];
}

const POLL_MS = 10000;

/**
 * Single source of truth for wallet data. Before this, TopBar, the
 * dashboard stats panel, and the recent-activity panel each ran their own
 * independent poll of GET /api/wallet — three network calls a page for the
 * same data. Now there's one store; `useWalletPolling()` (below) keeps
 * exactly one interval alive for as long as anything on the page needs it.
 */
export const { useStore: useWalletStore, usePolling: useWalletPolling } =
  createPollingStore<WalletStoreState, { balanceCents: number; transactions: Transaction[] }>({
    endpoint: '/api/wallet',
    intervalMs: POLL_MS,
    initialState: { balanceCents: null, transactions: [] },
    select: (data) => ({ balanceCents: data.balanceCents, transactions: data.transactions }),
  });
