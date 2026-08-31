'use client';

import { useEffect, useState } from 'react';
import { CheckIcon, XIcon } from '../icons';
import { TablePagination } from '../TablePagination';
import { SearchInput } from '../SearchInput';
import { LoadingOverlay } from '../LoadingOverlay';
import { TabBar } from '../TabBar';

interface Suggestion {
  id: string;
  name: string;
  note: string | null;
  submittedEmail: string | null;
  status: 'PENDING' | 'APPROVED' | 'REJECTED';
  createdAt: string;
  user: { email: string } | null;
}

interface StatusCounts {
  all: number;
  pending: number;
  approved: number;
  rejected: number;
}

interface PaginatedSuggestions {
  items: Suggestion[];
  total: number;
  page: number;
  limit: number;
  pageCount: number;
  statusCounts?: StatusCounts;
}

const STATUS_STYLES: Record<Suggestion['status'], string> = {
  PENDING: 'bg-amber-50 text-amber-600',
  APPROVED: 'bg-emerald-50 text-emerald-600',
  REJECTED: 'bg-rose-50 text-rose-600',
};

const EMPTY_COUNTS: StatusCounts = { all: 0, pending: 0, approved: 0, rejected: 0 };
const TABS = [
  { key: '', label: 'All' },
  { key: 'pending', label: 'Pending' },
  { key: 'approved', label: 'Approved' },
  { key: 'rejected', label: 'Rejected' },
];

export function AdminSuggestionsClient({ initialData }: { initialData: PaginatedSuggestions }) {
  const [suggestions, setSuggestions] = useState(initialData.items);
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
      const res = await fetch(`/api/admin/suggestions?${params.toString()}`, { cache: 'no-store' });
      if (res.ok) {
        const data: PaginatedSuggestions = await res.json();
        setSuggestions(data.items);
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

  async function review(id: string, status: 'APPROVED' | 'REJECTED') {
    await fetch(`/api/admin/suggestions/${id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ status }),
    });
    fetchList();
  }

  return (
    <div className="flex h-full min-h-0 flex-1 flex-col rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
      <div className="mb-4 flex shrink-0 flex-wrap items-center justify-between gap-3">
        <TabBar
          tabs={[
            { ...TABS[0], count: counts.all },
            { ...TABS[1], count: counts.pending },
            { ...TABS[2], count: counts.approved },
            { ...TABS[3], count: counts.rejected },
          ]}
          active={statusTab}
          onChange={handleTabChange}
        />
        <SearchInput value={searchInput} onChange={setSearchInput} onSubmit={handleSearchSubmit} onClear={handleClearSearch} placeholder="Search by service name..." />
      </div>

      <div className="relative min-h-0 flex-1 overflow-auto">
        {loading && <LoadingOverlay />}
        <table className="w-full min-w-[840px] text-sm">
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
                {/* suppressHydrationWarning: renders in the viewer's own timezone, which the
                    server can't know ahead of time — corrects itself instantly on mount. */}
                <td className="py-2 text-slate-500" suppressHydrationWarning>
                  {new Date(s.createdAt).toLocaleDateString()}
                </td>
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
          </tbody>
        </table>
        {suggestions.length === 0 && <p className="py-8 text-center text-sm text-slate-400">No suggestions found.</p>}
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
