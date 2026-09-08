'use client';

import { useEffect, useState } from 'react';
import { TablePagination } from '../TablePagination';
import { SearchInput } from '../SearchInput';
import { LoadingOverlay } from '../LoadingOverlay';
import { DashboardPageHeader } from '../DashboardPageHeader';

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
      .catch(() => {
        // transient network error — keep whatever was last on screen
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
    <div className="flex h-full flex-col">
      <DashboardPageHeader title="Audit Log" subtitle="Every admin action, in order." />

      <div className="mb-4 shrink-0">
        <SearchInput value={searchInput} onChange={setSearchInput} onSubmit={handleSearchSubmit} onClear={handleClearSearch} placeholder="Search by action or target..." />
      </div>

      <div className="flex h-full min-h-0 flex-1 flex-col rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
        <div className="relative min-h-0 flex-1 overflow-auto">
          {loading && <LoadingOverlay />}
          <table className="w-full min-w-[720px] text-sm">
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
                  {/* suppressHydrationWarning: renders in the viewer's own timezone, which the
                      server can't know ahead of time — corrects itself instantly on mount. */}
                  <td className="py-2 text-xs text-slate-500" suppressHydrationWarning>
                    {new Date(entry.createdAt).toLocaleString()}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          {entries.length === 0 && <p className="py-8 text-center text-sm text-slate-400">No audit log entries found.</p>}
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
    </div>
  );
}
