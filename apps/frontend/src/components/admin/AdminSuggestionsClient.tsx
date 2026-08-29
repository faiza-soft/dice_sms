'use client';

import { useEffect, useState } from 'react';
import { CheckIcon, SearchIcon, XIcon } from '../icons';
import { TablePagination } from '../TablePagination';

interface Suggestion {
  id: string;
  name: string;
  note: string | null;
  submittedEmail: string | null;
  status: 'PENDING' | 'APPROVED' | 'REJECTED';
  createdAt: string;
  user: { email: string } | null;
}

interface PaginatedSuggestions {
  items: Suggestion[];
  total: number;
  page: number;
  limit: number;
  pageCount: number;
}

const STATUS_STYLES: Record<Suggestion['status'], string> = {
  PENDING: 'bg-amber-50 text-amber-600',
  APPROVED: 'bg-emerald-50 text-emerald-600',
  REJECTED: 'bg-rose-50 text-rose-600',
};

export function AdminSuggestionsClient({ initialData }: { initialData: PaginatedSuggestions }) {
  const [suggestions, setSuggestions] = useState(initialData.items);
  const [total, setTotal] = useState(initialData.total);
  const [pageCount, setPageCount] = useState(initialData.pageCount);
  const [page, setPage] = useState(initialData.page);
  const [limit, setLimit] = useState(initialData.limit);
  const [searchInput, setSearchInput] = useState('');
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(false);

  async function fetchList() {
    const params = new URLSearchParams({ page: String(page), limit: String(limit) });
    if (search) params.set('search', search);
    setLoading(true);
    try {
      const res = await fetch(`/api/admin/suggestions?${params.toString()}`, { cache: 'no-store' });
      if (res.ok) {
        const data: PaginatedSuggestions = await res.json();
        setSuggestions(data.items);
        setTotal(data.total);
        setPageCount(data.pageCount);
      }
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    fetchList();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [page, limit, search]);

  function handleSearchSubmit(e: React.FormEvent) {
    e.preventDefault();
    setSearch(searchInput);
    setPage(1);
  }

  function handleClearSearch() {
    setSearchInput('');
    setSearch('');
    setPage(1);
  }

  async function review(id: string, status: 'APPROVED' | 'REJECTED') {
    await fetch(`/api/admin/suggestions/${id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ status }),
    });
    fetchList();
  }

  return (
    <div className="flex h-[calc(100vh-104px)] flex-col rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
      <div className="mb-4 flex shrink-0 items-center">
        <form onSubmit={handleSearchSubmit} className="flex items-center gap-2">
          <div className="relative w-64">
            <input
              type="text"
              placeholder="Search by service name..."
              value={searchInput}
              onChange={(e) => setSearchInput(e.target.value)}
              className="w-full rounded-lg border border-slate-200 bg-slate-50 py-1.5 pl-3 pr-8 text-xs text-slate-700 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-indigo-500/30"
            />
            {searchInput && (
              <button
                type="button"
                onClick={handleClearSearch}
                aria-label="Clear search"
                className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700"
              >
                <XIcon width={14} height={14} />
              </button>
            )}
          </div>
          <button
            type="submit"
            className="flex items-center gap-1.5 rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
          >
            <SearchIcon width={14} height={14} /> Search
          </button>
        </form>
      </div>

      <div className="relative min-h-0 flex-1 overflow-auto">
        {loading && (
          <div className="absolute inset-0 z-20 flex items-center justify-center bg-white/60">
            <div className="h-6 w-6 animate-spin rounded-full border-2 border-slate-200 border-t-indigo-600" />
          </div>
        )}
        <table className="w-full text-sm">
          <thead className="sticky top-0 z-10 bg-white text-left text-xs uppercase tracking-wide text-slate-400">
            <tr>
              <th className="pb-2 font-medium">Service</th>
              <th className="pb-2 font-medium">Note</th>
              <th className="pb-2 font-medium">From</th>
              <th className="pb-2 font-medium">Status</th>
              <th className="pb-2 font-medium">Submitted</th>
              <th className="pb-2 font-medium" />
            </tr>
          </thead>
          <tbody>
            {suggestions.map((s) => (
              <tr key={s.id} className="border-t border-slate-100 align-top">
                <td className="py-2 text-slate-900">{s.name}</td>
                <td className="py-2 max-w-xs truncate text-slate-600">{s.note ?? '—'}</td>
                <td className="py-2 text-slate-600">{s.user?.email ?? s.submittedEmail ?? '—'}</td>
                <td className="py-2">
                  <span className={`rounded-full px-2 py-0.5 text-xs font-medium ${STATUS_STYLES[s.status]}`}>
                    {s.status}
                  </span>
                </td>
                <td className="py-2 text-slate-500">{new Date(s.createdAt).toLocaleDateString()}</td>
                <td className="py-2 text-right whitespace-nowrap">
                  {s.status === 'PENDING' && (
                    <>
                      <button
                        onClick={() => review(s.id, 'APPROVED')}
                        title="Approve"
                        aria-label="Approve"
                        className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-emerald-600"
                      >
                        <CheckIcon width={15} height={15} />
                      </button>
                      <button
                        onClick={() => review(s.id, 'REJECTED')}
                        title="Reject"
                        aria-label="Reject"
                        className="ml-1 rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-rose-600"
                      >
                        <XIcon width={15} height={15} />
                      </button>
                    </>
                  )}
                </td>
              </tr>
            ))}
            {suggestions.length === 0 && (
              <tr>
                <td colSpan={6} className="py-6 text-center text-sm text-slate-400">
                  No suggestions found.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      <div className="mt-3 shrink-0">
        <TablePagination
          page={page}
          pageCount={pageCount}
          totalItems={total}
          onPageChange={setPage}
          pageSize={limit}
          onPageSizeChange={(size) => {
            setLimit(size);
            setPage(1);
          }}
        />
      </div>
    </div>
  );
}
