'use client';

import { useEffect, useState } from 'react';
import { PowerIcon, SearchIcon, XIcon } from '../icons';
import { TablePagination } from '../TablePagination';
import { formatPrice } from '@/lib/format';

interface AdminProvider {
  id: string;
  providerName: string;
  liveBalanceCents: number;
  priority: number;
  isActive: boolean;
  healthStatus: string;
}

interface PaginatedProviders {
  items: AdminProvider[];
  total: number;
  page: number;
  limit: number;
  pageCount: number;
}

export function AdminProvidersClient({ initialData }: { initialData: PaginatedProviders }) {
  const [providers, setProviders] = useState(initialData.items);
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
      const res = await fetch(`/api/admin/providers?${params.toString()}`, { cache: 'no-store' });
      if (res.ok) {
        const data: PaginatedProviders = await res.json();
        setProviders(data.items);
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

  async function toggleActive(provider: AdminProvider) {
    await fetch(`/api/admin/providers/${provider.id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ isActive: !provider.isActive }),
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
              placeholder="Search providers..."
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
              <th className="pb-2 font-medium">Provider</th>
              <th className="pb-2 font-medium">Live balance</th>
              <th className="pb-2 font-medium">Priority</th>
              <th className="pb-2 font-medium">Health</th>
              <th className="pb-2 font-medium">Active</th>
              <th className="pb-2 font-medium" />
            </tr>
          </thead>
          <tbody>
            {providers.map((p) => (
              <tr key={p.id} className="border-t border-slate-100">
                <td className="py-2 capitalize text-slate-900">{p.providerName}</td>
                <td className="py-2 text-slate-600">{formatPrice(p.liveBalanceCents)}</td>
                <td className="py-2 text-slate-600">{p.priority}</td>
                <td className="py-2">
                  <span
                    className={`rounded-full px-2 py-0.5 text-xs font-medium ${
                      p.healthStatus === 'healthy'
                        ? 'bg-emerald-50 text-emerald-600'
                        : p.healthStatus === 'degraded'
                          ? 'bg-amber-50 text-amber-600'
                          : 'bg-slate-100 text-slate-500'
                    }`}
                  >
                    {p.healthStatus}
                  </span>
                </td>
                <td className="py-2">
                  <span
                    className={`rounded-full px-2 py-0.5 text-xs font-medium ${
                      p.isActive ? 'bg-emerald-50 text-emerald-600' : 'bg-slate-100 text-slate-500'
                    }`}
                  >
                    {p.isActive ? 'Active' : 'Inactive'}
                  </span>
                </td>
                <td className="py-2 text-right">
                  <button
                    onClick={() => toggleActive(p)}
                    title={p.isActive ? 'Deactivate' : 'Activate'}
                    aria-label={p.isActive ? 'Deactivate' : 'Activate'}
                    className={`rounded-lg p-1.5 hover:bg-slate-100 ${p.isActive ? 'text-slate-400 hover:text-rose-600' : 'text-slate-400 hover:text-emerald-600'}`}
                  >
                    <PowerIcon width={15} height={15} />
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        {providers.length === 0 && <p className="py-8 text-center text-sm text-slate-400">No providers found.</p>}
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
