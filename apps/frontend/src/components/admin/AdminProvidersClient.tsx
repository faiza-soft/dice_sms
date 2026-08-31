'use client';

import { useEffect, useState } from 'react';
import { TablePagination } from '../TablePagination';
import { SearchInput } from '../SearchInput';
import { LoadingOverlay } from '../LoadingOverlay';
import { TabBar } from '../TabBar';
import { ToggleSwitch } from '../ToggleSwitch';
import { formatPrice } from '@/lib/format';

interface AdminProvider {
  id: string;
  providerName: string;
  liveBalanceCents: number;
  priority: number;
  isActive: boolean;
  healthStatus: string;
}

interface StatusCounts {
  all: number;
  active: number;
  inactive: number;
}

interface PaginatedProviders {
  items: AdminProvider[];
  total: number;
  page: number;
  limit: number;
  pageCount: number;
  statusCounts?: StatusCounts;
}

const EMPTY_COUNTS: StatusCounts = { all: 0, active: 0, inactive: 0 };
const TABS = [
  { key: '', label: 'All' },
  { key: 'active', label: 'Active' },
  { key: 'inactive', label: 'Inactive' },
];

export function AdminProvidersClient({ initialData }: { initialData: PaginatedProviders }) {
  const [providers, setProviders] = useState(initialData.items);
  const [total, setTotal] = useState(initialData.total);
  const [pageCount, setPageCount] = useState(initialData.pageCount);
  const [page, setPage] = useState(initialData.page);
  const [limit, setLimit] = useState(initialData.limit);
  const [searchInput, setSearchInput] = useState('');
  const [search, setSearch] = useState('');
  const [statusTab, setStatusTab] = useState('');
  const [counts, setCounts] = useState<StatusCounts>(initialData.statusCounts ?? EMPTY_COUNTS);
  const [loading, setLoading] = useState(false);

  async function fetchList() {
    const params = new URLSearchParams({ page: String(page), limit: String(limit) });
    if (search) params.set('search', search);
    if (statusTab) params.set('status', statusTab);
    setLoading(true);
    try {
      const res = await fetch(`/api/admin/providers?${params.toString()}`, { cache: 'no-store' });
      if (res.ok) {
        const data: PaginatedProviders = await res.json();
        setProviders(data.items);
        setTotal(data.total);
        setPageCount(data.pageCount);
        if (data.statusCounts) setCounts(data.statusCounts);
      }
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    fetchList();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [page, limit, search, statusTab]);

  function handleTabChange(key: string) {
    setStatusTab(key);
    setPage(1);
  }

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
    <div className="flex h-full min-h-0 flex-1 flex-col rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
      <div className="mb-4 flex shrink-0 flex-wrap items-center justify-between gap-3">
        <TabBar
          tabs={[
            { ...TABS[0], count: counts.all },
            { ...TABS[1], count: counts.active },
            { ...TABS[2], count: counts.inactive },
          ]}
          active={statusTab}
          onChange={handleTabChange}
        />
        <SearchInput value={searchInput} onChange={setSearchInput} onSubmit={handleSearchSubmit} onClear={handleClearSearch} placeholder="Search providers..." />
      </div>

      <div className="relative min-h-0 flex-1 overflow-auto">
        {loading && <LoadingOverlay />}
        <table className="w-full min-w-[840px] text-sm">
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
                  <ToggleSwitch
                    checked={p.isActive}
                    onChange={() => toggleActive(p)}
                    label={p.isActive ? 'Deactivate' : 'Activate'}
                  />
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
