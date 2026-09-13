import { act, renderHook } from '@testing-library/react';
import { createPollingStore } from './createPollingStore';

/**
 * Direct coverage for the shared factory behind useRentalsStore/
 * useWalletStore (see docs/CODE_REVIEW.md M-8) — the subtle part being
 * tested here is the ref-counted polling (start on first subscriber, stop
 * on last), since each call to createPollingStore() gets its own
 * subscriberCount/intervalHandle closure rather than sharing file-scope
 * globals across stores.
 */
describe('createPollingStore', () => {
  let fetchMock: jest.Mock;

  beforeEach(() => {
    fetchMock = jest.fn();
    (global as unknown as { fetch: jest.Mock }).fetch = fetchMock;
    jest.useFakeTimers();
  });

  afterEach(() => {
    jest.useRealTimers();
  });

  function makeStore() {
    return createPollingStore<{ count: number }, { count: number }>({
      endpoint: '/api/count',
      intervalMs: 1000,
      initialState: { count: 0 },
      select: (data) => ({ count: data.count }),
    });
  }

  it('hydrate() sets state directly, without a network call', () => {
    const { useStore } = makeStore();
    act(() => useStore.getState().hydrate({ count: 5 }));
    expect(useStore.getState().count).toBe(5);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('refresh() updates state from the selected response on success', async () => {
    const { useStore } = makeStore();
    fetchMock.mockResolvedValue({ ok: true, json: async () => ({ count: 42 }) });
    await act(() => useStore.getState().refresh());
    expect(useStore.getState().count).toBe(42);
  });

  it('refresh() keeps the last known state on a non-ok response', async () => {
    const { useStore } = makeStore();
    act(() => useStore.getState().hydrate({ count: 7 }));
    fetchMock.mockResolvedValue({ ok: false });
    await act(() => useStore.getState().refresh());
    expect(useStore.getState().count).toBe(7);
  });

  it('refresh() keeps the last known state on a network failure, without throwing', async () => {
    const { useStore } = makeStore();
    act(() => useStore.getState().hydrate({ count: 9 }));
    fetchMock.mockRejectedValue(new Error('network error'));
    await expect(act(() => useStore.getState().refresh())).resolves.toBeUndefined();
    expect(useStore.getState().count).toBe(9);
  });

  describe('usePolling (ref-counted shared interval)', () => {
    it('starts the interval on the first subscriber and calls refresh on every tick', async () => {
      const { useStore, usePolling } = makeStore();
      fetchMock.mockResolvedValue({ ok: true, json: async () => ({ count: 1 }) });
      renderHook(() => usePolling());

      expect(fetchMock).not.toHaveBeenCalled();
      await act(async () => {
        jest.advanceTimersByTime(1000);
        await Promise.resolve();
      });
      expect(fetchMock).toHaveBeenCalledTimes(1);
      expect(useStore.getState().count).toBe(1);
    });

    it('does not start a second interval for a second concurrent subscriber', async () => {
      const { usePolling } = makeStore();
      fetchMock.mockResolvedValue({ ok: true, json: async () => ({ count: 1 }) });
      renderHook(() => usePolling());
      renderHook(() => usePolling());

      await act(async () => {
        jest.advanceTimersByTime(1000);
        await Promise.resolve();
      });
      // One shared interval, not one per subscriber.
      expect(fetchMock).toHaveBeenCalledTimes(1);
    });

    it('keeps polling while at least one subscriber remains, and stops once the last unmounts', async () => {
      const { usePolling } = makeStore();
      fetchMock.mockResolvedValue({ ok: true, json: async () => ({ count: 1 }) });
      const first = renderHook(() => usePolling());
      const second = renderHook(() => usePolling());

      first.unmount();
      await act(async () => {
        jest.advanceTimersByTime(1000);
        await Promise.resolve();
      });
      // Second subscriber still mounted — polling continues.
      expect(fetchMock).toHaveBeenCalledTimes(1);

      second.unmount();
      fetchMock.mockClear();
      await act(async () => {
        jest.advanceTimersByTime(5000);
        await Promise.resolve();
      });
      // No subscribers left — the interval was cleared.
      expect(fetchMock).not.toHaveBeenCalled();
    });
  });
});
