'use client';

import { TablePagination } from '../TablePagination';
import { SearchInput } from '../SearchInput';
import { LoadingOverlay } from '../LoadingOverlay';
import { DashboardPageHeader } from '../DashboardPageHeader';
import { usePaginatedList } from '@/hooks/usePaginatedList';
import { Paginated } from '@/lib/pagination';

interface AuditLogEntry {
  id: string;
  adminId: string;
  action: string;
  target: string | null;
  meta: Record<string, unknown> | null;
  createdAt: string;
}

export function AdminAuditLogClient({ initialData }: { initialData: Paginated<AuditLogEntry> }) {
  const {
    items: entries,
    total,
    pageCount,
    page,
    setPage,
    limit,
    setLimit,
    searchInput,
    setSearchInput,
    submitSearch,
    clearSearch,
    loading,
  } = usePaginatedList<AuditLogEntry>('/api/admin/audit-log', initialData);

  return (
    <div className="flex h-full flex-col">
      <DashboardPageHeader title="Audit Log" subtitle="Every admin action, in order." />

      <div className="mb-4 shrink-0">
        <SearchInput value={searchInput} onChange={setSearchInput} onSubmit={submitSearch} onClear={clearSearch} placeholder="Search by action or target..." />
      </div>

      <div className="flex h-full min-h-0 flex-1 flex-col rounded-2xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900">
        <p className="mb-1 shrink-0 text-xs text-slate-400 sm:hidden dark:text-slate-500">Swipe the table to see more →</p>
        <div className="relative min-h-0 flex-1 overflow-auto">
          {loading && <LoadingOverlay />}
          <table className="w-full min-w-[720px] text-sm">
            <thead className="sticky top-0 z-10 bg-white text-left text-xs uppercase tracking-wide text-slate-400 dark:bg-slate-900 dark:text-slate-500">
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
                <tr key={entry.id} className="border-t border-slate-100 align-top dark:border-slate-800">
                  <td className="py-2 font-mono text-xs text-slate-900 dark:text-slate-100">{entry.action}</td>
                  <td className="py-2 font-mono text-xs text-slate-600 dark:text-slate-400">{entry.target ?? '—'}</td>
                  <td className="py-2 font-mono text-xs text-slate-500 dark:text-slate-400">{entry.adminId}</td>
                  <td className="py-2 max-w-xs truncate text-xs text-slate-500 dark:text-slate-400">
                    {entry.meta ? JSON.stringify(entry.meta) : '—'}
                  </td>
                  {/* suppressHydrationWarning: renders in the viewer's own timezone, which the
                      server can't know ahead of time — corrects itself instantly on mount. */}
                  <td className="py-2 text-xs text-slate-500 dark:text-slate-400" suppressHydrationWarning>
                    {new Date(entry.createdAt).toLocaleString()}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          {entries.length === 0 && <p className="py-8 text-center text-sm text-slate-400 dark:text-slate-500">No audit log entries found.</p>}
        </div>

        <div className="mt-3 shrink-0">
          <TablePagination
            page={page}
            pageCount={pageCount}
            totalItems={total}
            onPageChange={setPage}
            pageSize={limit}
            onPageSizeChange={setLimit}
          />
        </div>
      </div>
    </div>
  );
}
