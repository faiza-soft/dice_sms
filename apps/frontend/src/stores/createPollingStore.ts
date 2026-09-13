import { useEffect } from 'react';
import { create } from 'zustand';

interface PollingStoreConfig<T, R> {
  endpoint: string;
  intervalMs: number;
  initialState: T;
  /** Maps the raw fetch response JSON to this store's state shape. */
  select: (response: R) => T;
}

type PollingStoreState<T> = T & {
  hydrate: (data: T) => void;
  refresh: () => Promise<void>;
};

/**
 * Shared "single source of truth + one shared poll interval" pattern behind
 * useRentalsStore/useRentalsPolling and useWalletStore/useWalletPolling
 * (see docs/CODE_REVIEW.md M-8) — hydrate/refresh (fetch + res.ok check +
 * set + swallow-and-keep-last-on-a-failed-refresh), plus a ref-counted
 * `usePolling()` hook that starts the shared interval on the first
 * subscriber and stops it once the last one unmounts.
 *
 * `subscriberCount`/`intervalHandle` live in this factory-call's own
 * closure — one independent pair per store it creates — rather than as
 * file-scope globals a store module owns directly, so two stores built
 * from this factory can never share (or accidentally leak into) each
 * other's ref count.
 */
export function createPollingStore<T extends object, R = T>({
  endpoint,
  intervalMs,
  initialState,
  select,
}: PollingStoreConfig<T, R>) {
  const useStore = create<PollingStoreState<T>>((set) => ({
    ...initialState,
    hydrate: (data: T) => set(data),
    refresh: async () => {
      try {
        const res = await fetch(endpoint, { cache: 'no-store' });
        if (res.ok) set(select((await res.json()) as R));
      } catch {
        // transient network error — keep the last known data on screen
      }
    },
  }));

  let subscriberCount = 0;
  let intervalHandle: ReturnType<typeof setInterval> | null = null;

  /** Call once per component that needs this store's live data (in addition to reading `useStore()`). */
  function usePolling() {
    useEffect(() => {
      subscriberCount += 1;
      if (subscriberCount === 1) {
        intervalHandle = setInterval(() => {
          void useStore.getState().refresh();
        }, intervalMs);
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

  return { useStore, usePolling };
}
