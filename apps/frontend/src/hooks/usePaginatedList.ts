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
  /**
   * Extra filter params (e.g. the admin Services page's provider filter) —
   * merged into the query string alongside page/limit/search. A fresh
   * object literal every render is fine: the fetch effect keys off its
   * JSON-serialized value (extraParamsKey below), not reference identity,
   * so it only refetches when the actual values change.
   */
  extraParams?: Record<string, string>,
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
  const extraParamsKey = extraParams ? JSON.stringify(extraParams) : '';
  // Read via ref, not a fetchList dependency — extraParamsKey already
  // drives its own dedicated effect below (reset-to-page-1-or-refetch);
  // also depending on it here would fire a second, redundant fetch on
  // every extraParams change (one from fetchList's own identity changing,
  // one from the page-reset effect it triggers).
  const extraParamsRef = useRef(extraParams);
  // Declared above the fetching effects, so it has always run before them.
  useEffect(() => {
    extraParamsRef.current = extraParams;
  });

  const fetchList = useCallback(async (opts?: { silent?: boolean }) => {
    const requestId = ++requestIdRef.current;
    const params = new URLSearchParams({ page: String(page), limit: String(limit) });
    if (search) params.set('search', search);
    if (extraParamsRef.current) {
      for (const [key, value] of Object.entries(extraParamsRef.current)) {
        if (value) params.set(key, value);
      }
    }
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

  // extraParams changed (e.g. the provider filter) — same "start back at
  // page 1" behavior as submitSearch/clearSearch below. Exactly one fetch
  // either way: if the page actually moves to 1, that state change alone
  // reruns fetchList's own effect above (page is already in its deps); if
  // we're already on page 1, setPage(1) is a no-op React won't re-render
  // for, so fetchList is called directly instead — otherwise a filter
  // change while already on page 1 would silently never refetch.
  const isFirstRender = useRef(true);
  useEffect(() => {
    if (isFirstRender.current) {
      isFirstRender.current = false;
      return;
    }
    if (page === 1) {
      fetchList();
    } else {
      setPage(1);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- intentionally only reacts to extraParamsKey changing; page/fetchList are read from this render's closure, not tracked as triggers.
  }, [extraParamsKey]);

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
