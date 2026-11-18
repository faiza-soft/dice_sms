import { act, renderHook, waitFor } from '@testing-library/react';
import { usePaginatedList } from './usePaginatedList';

interface Item {
  id: string;
}

/**
 * ADR-006 regression coverage — the actual bug: deleting the only item on
 * the last page (or a page emptied by a narrowed search) left `page`
 * pointing past the end, showing an empty list instead of stepping back to
 * the last page that still has something. Never allowed to go below 1.
 */
describe('usePaginatedList — empty-page correction', () => {
  let fetchMock: jest.Mock;

  beforeEach(() => {
    fetchMock = jest.fn();
    (global as unknown as { fetch: jest.Mock }).fetch = fetchMock;
  });

  const initialData = { items: [{ id: 'a' }], total: 11, page: 2, limit: 10, pageCount: 2 };

  it('steps back to the previous page when the current page comes back empty', async () => {
    // Simulates: hook mounts already on page 2 (its own mount-effect fetch
    // below returns page 2 as newly empty, e.g. its one item was just
    // deleted), then the corrected fetch at page 1 returns real data.
    fetchMock
      .mockResolvedValueOnce({ ok: true, json: async () => ({ items: [], total: 10, page: 2, limit: 10, pageCount: 1 }) })
      .mockResolvedValueOnce({
        ok: true,
        json: async () => ({ items: Array.from({ length: 10 }, (_, i) => ({ id: `item-${i}` })), total: 10, page: 1, limit: 10, pageCount: 1 }),
      });

    const { result } = renderHook(() => usePaginatedList<Item>('/api/things', initialData));

    await waitFor(() => expect(result.current.page).toBe(1));
    await waitFor(() => expect(result.current.items).toHaveLength(10));
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(fetchMock.mock.calls[1][0]).toContain('page=1');
  });

  it('never steps below page 1 — a genuinely empty result set on page 1 just shows empty', async () => {
    fetchMock.mockResolvedValue({ ok: true, json: async () => ({ items: [], total: 0, page: 1, limit: 10, pageCount: 1 }) });

    const { result } = renderHook(() =>
      usePaginatedList<Item>('/api/things', { items: [], total: 0, page: 1, limit: 10, pageCount: 1 }),
    );

    await waitFor(() => expect(fetchMock).toHaveBeenCalled());
    await act(async () => {
      await Promise.resolve();
    });

    expect(result.current.page).toBe(1);
    expect(result.current.items).toEqual([]);
  });

  it('cascades back through multiple emptied pages down to the last real one', async () => {
    // Started on page 3; pages 3 and 2 both come back empty (a bulk
    // delete), page 1 has data.
    fetchMock
      .mockResolvedValueOnce({ ok: true, json: async () => ({ items: [], total: 5, page: 3, limit: 10, pageCount: 1 }) })
      .mockResolvedValueOnce({ ok: true, json: async () => ({ items: [], total: 5, page: 2, limit: 10, pageCount: 1 }) })
      .mockResolvedValueOnce({
        ok: true,
        json: async () => ({ items: [{ id: 'x' }], total: 5, page: 1, limit: 10, pageCount: 1 }),
      });

    const { result } = renderHook(() =>
      usePaginatedList<Item>('/api/things', { items: [{ id: 'a' }], total: 5, page: 3, limit: 10, pageCount: 3 }),
    );

    await waitFor(() => expect(result.current.page).toBe(1));
    await waitFor(() => expect(result.current.items).toEqual([{ id: 'x' }]));
    expect(fetchMock).toHaveBeenCalledTimes(3);
  });
});

/**
 * extraParams — the admin Services page's provider filter is the first
 * consumer: a generic merge-into-the-query-string filter, keyed off the
 * serialized value (not object reference) so a fresh literal every render
 * doesn't cause a refetch loop.
 */
describe('usePaginatedList — extraParams', () => {
  let fetchMock: jest.Mock;

  beforeEach(() => {
    fetchMock = jest.fn().mockResolvedValue({
      ok: true,
      json: async () => ({ items: [{ id: 'a' }], total: 1, page: 1, limit: 10, pageCount: 1 }),
    });
    (global as unknown as { fetch: jest.Mock }).fetch = fetchMock;
  });

  const initialData = { items: [], total: 0, page: 1, limit: 10, pageCount: 1 };

  it('includes a non-empty extraParams entry in the query string', async () => {
    renderHook(() => usePaginatedList<Item>('/api/things', initialData, { providerAccountId: 'acc-1' }));

    await waitFor(() => expect(fetchMock).toHaveBeenCalled());
    expect(fetchMock.mock.calls[0][0]).toContain('providerAccountId=acc-1');
  });

  it('omits an empty-string extraParams entry', async () => {
    renderHook(() => usePaginatedList<Item>('/api/things', initialData, { providerAccountId: '' }));

    await waitFor(() => expect(fetchMock).toHaveBeenCalled());
    expect(fetchMock.mock.calls[0][0]).not.toContain('providerAccountId');
  });

  it('refetches and resets to page 1 when extraParams changes, without refetching on every re-render of an equivalent object', async () => {
    const { rerender } = renderHook(
      ({ providerAccountId }: { providerAccountId: string }) =>
        usePaginatedList<Item>('/api/things', { ...initialData, page: 2 }, { providerAccountId }),
      { initialProps: { providerAccountId: 'acc-1' } },
    );

    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(1));

    // Same value, new object/render — must NOT trigger a second fetch.
    rerender({ providerAccountId: 'acc-1' });
    await act(async () => {
      await Promise.resolve();
    });
    expect(fetchMock).toHaveBeenCalledTimes(1);

    // Actually different value — must refetch, with page reset to 1.
    rerender({ providerAccountId: 'acc-2' });
    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(2));
    expect(fetchMock.mock.calls[1][0]).toContain('page=1');
    expect(fetchMock.mock.calls[1][0]).toContain('providerAccountId=acc-2');
  });
});
