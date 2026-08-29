'use client';

import { useEffect, useState } from 'react';
import { SearchIcon, XIcon } from '../icons';
import { TablePagination } from '../TablePagination';

interface AuditLogEntry {
  id: string;
  adminId: string;
  action: string;
  target: string | null;
  meta: Record<string, unknown> | null;
  createdAt: string;
}

interface PaginatedAuditLog {
  items: AuditLogEntry[];
  total: number;
  page: number;
  limit: number;
  pageCount: number;
}

export function AdminAuditLogClient({ initialData }: { initialData: PaginatedAuditLog }) {
  const [entries, setEntries] = useState(initialData.items);
  const [total, setTotal] = useState(initialData.total);
  const [pageCount, setPageCount] = useState(initialData.pageCount);
  const [page, setPage] = useState(initialData.page);
  const [limit, setLimit] = useState(initialData.limit);
  const [searchInput, setSearchInput] = useState('');
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    const params = new URLSearchParams({ page: String(page), limit: String(limit) });
    if (search) params.set('search', search);
    setLoading(true);
    fetch(`/api/admin/audit-log?${params.toString()}`, { cache: 'no-store' })
      .then((res) => (res.ok ? res.json() : null))
      .then((data: PaginatedAuditLog | null) => {
        if (!data) return;
        setEntries(data.items);
        setTotal(data.total);
        setPageCount(data.pageCount);
      })
      .finally(() => setLoading(false));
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

  return (
    <div className="flex h-[calc(100vh-104px)] flex-col rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
      <div className="mb-4 flex shrink-0 items-center">
        <form onSubmit={handleSearchSubmit} className="flex items-center gap-2">
          <div className="relative w-64">
            <input
              type="text"
              placeholder="Search by action or target..."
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
              <th className="pb-2 font-medium">Action</th>
              <th className="pb-2 font-medium">Target</th>
              <th className="pb-2 font-medium">Admin</th>
              <th className="pb-2 font-medium">Details</th>
              <th className="pb-2 font-medium">When</th>
            </tr>
          </thead>
          <tbody>
            {entries.map((entry) => (
              <tr key={entry.id} className="border-t border-slate-100 align-top">
                <td className="py-2 font-mono text-xs text-slate-900">{entry.action}</td>
                <td className="py-2 font-mono text-xs text-slate-600">{entry.target ?? '—'}</td>
                <td className="py-2 font-mono text-xs text-slate-500">{entry.adminId}</td>
                <td className="py-2 max-w-xs truncate text-xs text-slate-500">
                  {entry.meta ? JSON.stringify(entry.meta) : '—'}
                </td>
                <td className="py-2 text-xs text-slate-500">{new Date(entry.createdAt).toLocaleString()}</td>
              </tr>
            ))}
            {entries.length === 0 && (
              <tr>
                <td colSpan={5} className="py-6 text-center text-sm text-slate-400">
                  No audit log entries found.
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
