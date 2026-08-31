'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { CheckIcon } from '../icons';
import { TablePagination } from '../TablePagination';
import { SearchInput } from '../SearchInput';
import { LoadingOverlay } from '../LoadingOverlay';
import { TabBar } from '../TabBar';

interface FraudFlag {
  id: string;
  type: 'SHARED_SIGNUP_IP' | 'RENTAL_VELOCITY';
  detail: string;
  status: 'OPEN' | 'DISMISSED';
  createdAt: string;
  user: { email: string; isBanned: boolean } | null;
}

interface StatusCounts {
  all: number;
  open: number;
  dismissed: number;
}

interface PaginatedFlags {
  items: FraudFlag[];
  total: number;
  page: number;
  limit: number;
  pageCount: number;
  statusCounts?: StatusCounts;
}

const TYPE_LABELS: Record<FraudFlag['type'], string> = {
  SHARED_SIGNUP_IP: 'Shared signup IP',
  RENTAL_VELOCITY: 'Rental velocity',
};

const STATUS_STYLES: Record<FraudFlag['status'], string> = {
  OPEN: 'bg-amber-50 text-amber-600',
  DISMISSED: 'bg-slate-100 text-slate-500',
};

const EMPTY_COUNTS: StatusCounts = { all: 0, open: 0, dismissed: 0 };
const TABS = [
  { key: '', label: 'All' },
  { key: 'open', label: 'Open' },
  { key: 'dismissed', label: 'Dismissed' },
];

/**
 * Real content for what was a pure AdminEmptyState placeholder — backed by
 * FraudDetectionCron (runs hourly, flags only, never auto-bans). "Review
 * in Users" links out to the existing ban/adjust flow rather than
 * duplicating it here.
 */
export function AdminFraudClient({ initialData }: { initialData: PaginatedFlags }) {
  const [flags, setFlags] = useState(initialData.items);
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
      const res = await fetch(`/api/admin/fraud?${params.toString()}`, { cache: 'no-store' });
      if (res.ok) {
        const data: PaginatedFlags = await res.json();
        setFlags(data.items);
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

  async function dismiss(id: string) {
    await fetch(`/api/admin/fraud/${id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ status: 'DISMISSED' }),
    });
    fetchList();
  }

  return (
    <div className="flex h-full min-h-0 flex-1 flex-col rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
      <div className="mb-4 flex shrink-0 flex-wrap items-center justify-between gap-3">
        <TabBar
          tabs={[
            { ...TABS[0], count: counts.all },
            { ...TABS[1], count: counts.open },
            { ...TABS[2], count: counts.dismissed },
          ]}
          active={statusTab}
          onChange={handleTabChange}
        />
        <SearchInput value={searchInput} onChange={setSearchInput} onSubmit={handleSearchSubmit} onClear={handleClearSearch} placeholder="Search by email..." />
      </div>

      <div className="relative min-h-0 flex-1 overflow-auto">
        {loading && <LoadingOverlay />}
        <table className="w-full min-w-[840px] text-sm">
          <thead className="sticky top-0 z-10 bg-white text-left text-xs uppercase tracking-wide text-slate-400">
            <tr>
              <th className="pb-2 font-medium">Pattern</th>
              <th className="pb-2 font-medium">User</th>
              <th className="pb-2 font-medium">Detail</th>
              <th className="pb-2 font-medium">Status</th>
              <th className="pb-2 font-medium">Flagged</th>
              <th className="pb-2 font-medium" />
            </tr>
          </thead>
          <tbody>
            {flags.map((f) => (
              <tr key={f.id} className="border-t border-slate-100 align-top">
                <td className="py-2 font-medium text-slate-900">{TYPE_LABELS[f.type]}</td>
                <td className="py-2 text-slate-600">
                  {f.user?.email ?? '—'}
                  {f.user?.isBanned && (
                    <span className="ml-1.5 rounded-full bg-rose-50 px-1.5 py-0.5 text-[10px] font-medium text-rose-600">Banned</span>
                  )}
                </td>
                <td className="py-2 max-w-sm text-slate-600">{f.detail}</td>
                <td className="py-2">
                  <span className={`rounded-full px-2 py-0.5 text-xs font-medium ${STATUS_STYLES[f.status]}`}>{f.status}</span>
                </td>
                {/* suppressHydrationWarning: renders in the viewer's own timezone, which the
                    server can't know ahead of time — corrects itself instantly on mount. */}
                <td className="py-2 text-slate-500" suppressHydrationWarning>
                  {new Date(f.createdAt).toLocaleDateString()}
                </td>
                <td className="py-2 text-right whitespace-nowrap">
                  <span className="inline-flex items-center gap-1">
                    <Link
                      href="/admin/users"
                      className="rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs font-medium text-slate-600 hover:bg-slate-50"
                    >
                      Review in Users
                    </Link>
                    {f.status === 'OPEN' && (
                      <button
                        onClick={() => dismiss(f.id)}
                        title="Dismiss"
                        aria-label="Dismiss"
                        className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-emerald-600"
                      >
                        <CheckIcon width={15} height={15} />
                      </button>
                    )}
                  </span>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        {flags.length === 0 && (
          <p className="py-8 text-center text-sm text-slate-400">
            {statusTab === '' && search === '' ? 'No fraud signals found — checked hourly.' : 'No flags match this filter.'}
          </p>
        )}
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
