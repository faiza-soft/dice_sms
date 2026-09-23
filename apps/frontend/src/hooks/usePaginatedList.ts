import { useCallback, useEffect, useRef, useState } from 'react';
import { Paginated } from '@/lib/pagination';

interface UsePaginatedListResult<T> {
  items: T[];
  total: number;
  pageCount: number;
  page: number;
  setPage: (page: number) => void;
  limit: number;
  setLimit: (limit: number) => void;
  search: string;
  searchInput: string;
  setSearchInput: (value: string) => void;
  submitSearch: (e?: { preventDefault?: () => void }) => void;
  clearSearch: () => void;
  loading: boolean;
  /** `silent: true` skips the loading flag — for a refresh after a row-level
   *  mutation (toggle/verify/delete/add) whose own toast already gives
   *  feedback, so the whole list doesn't visibly dim/reload for a change
   *  that's really just one row. Omit it (or pass nothing) for a
   *  user-initiated page/search change, where the loading state is the
   *  right feedback. */
  refetch: (opts?: { silent?: boolean }) => Promise<void>;
}

/**
 * The items/total/pageCount/page/limit/search state cluster, fetchList,
 * and search handlers that ~10 admin list components used to reimplement
 * by hand (see docs/CODE_REVIEW.md A-2). A silent network failure keeps
 * whatever was last on screen rather than throwing an unhandled rejection
 * — matching the two admin pages that already documented that intent by
 * hand, applied uniformly here. useCallback + a single-dependency effect
 * satisfies react-hooks/exhaustive-deps without a suppression comment.
 */
export function usePaginatedList<T>(
  endpoint: string,
  initialData: Paginated<T>,
): UsePaginatedListResult<T> {
  const [items, setItems] = useState(initialData.items);
  const [total, setTotal] = useState(initialData.total);
  const [pageCount, setPageCount] = useState(initialData.pageCount);
  const [page, setPage] = useState(initialData.page);
  const [limit, setLimitState] = useState(initialData.limit);
  const [searchInput, setSearchInput] = useState('');
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(false);
  // Bumped on every fetchList call; a response only gets applied if it's
  // still the most recent one requested. Without this, rapid page/limit/
  // search changes could let an earlier, slower response land after a
  // later, faster one and silently overwrite the newer data with stale
  // results.
  const requestIdRef = useRef(0);

  const fetchList = useCallback(async (opts?: { silent?: boolean }) => {
    const requestId = ++requestIdRef.current;
    const params = new URLSearchParams({ page: String(page), limit: String(limit) });
    if (search) params.set('search', search);
    if (!opts?.silent) setLoading(true);
    try {
      const res = await fetch(`${endpoint}?${params}`, { cache: 'no-store' });
      if (requestIdRef.current !== requestId) return; // a newer request has since superseded this one
      if (res.ok) {
        const data: Paginated<T> = await res.json();
        if (requestIdRef.current !== requestId) return;
        // ADR-006: the page we're sitting on came back empty (e.g. the last
        // item on it was just deleted, or a search/filter narrowed the
        // result set out from under us) but earlier pages still have
        // something — step back one page instead of leaving the visible
        // list stuck on an empty page. setPage triggers fetchList's own
        // effect to refetch at the corrected page; if THAT page is also
        // empty (every item on the tail end was deleted at once), the same
        // check runs again and steps back further, terminating at page 1
        // (which never re-triggers this, so it can't loop past there).
        if (data.items.length === 0 && page > 1) {
          setPage(page - 1);
          return;
        }
        setItems(data.items);
        setTotal(data.total);
        setPageCount(data.pageCount);
      }
    } catch {
      // Network failure — keep whatever was last on screen.
    } finally {
      if (requestIdRef.current === requestId && !opts?.silent) setLoading(false);
    }
  }, [endpoint, page, limit, search]);

  useEffect(() => {
    fetchList();
  }, [fetchList]);

  function setLimit(next: number) {
    setLimitState(next);
    setPage(1);
  }

  function submitSearch(e?: { preventDefault?: () => void }) {
    e?.preventDefault?.();
    setSearch(searchInput);
    setPage(1);
  }

  function clearSearch() {
    setSearchInput('');
    setSearch('');
    setPage(1);
  }

  return {
    items,
    total,
    pageCount,
    page,
    setPage,
    limit,
    setLimit,
    search,
    searchInput,
    setSearchInput,
    submitSearch,
    clearSearch,
    loading,
    refetch: fetchList,
  };
}
