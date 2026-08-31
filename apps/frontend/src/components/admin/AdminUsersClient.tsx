'use client';

import { useEffect, useState } from 'react';
import { BanIcon, CheckIcon } from '../icons';
import { TablePagination } from '../TablePagination';
import { SearchInput } from '../SearchInput';
import { LoadingOverlay } from '../LoadingOverlay';
import { TabBar } from '../TabBar';
import { useCurrentRole } from '@/hooks/useCurrentRole';
import { formatPrice } from '@/lib/format';

interface AdminUser {
  id: string;
  email: string;
  balanceCents: number;
  rentalLimit: number;
  isBanned: boolean;
  createdAt: string;
}

interface StatusCounts {
  all: number;
  active: number;
  banned: number;
}

interface PaginatedUsers {
  items: AdminUser[];
  total: number;
  page: number;
  limit: number;
  pageCount: number;
  statusCounts?: StatusCounts;
}

const EMPTY_COUNTS: StatusCounts = { all: 0, active: 0, banned: 0 };
const TABS = [
  { key: '', label: 'All' },
  { key: 'active', label: 'Active' },
  { key: 'banned', label: 'Banned' },
];

export function AdminUsersClient({ initialData }: { initialData: PaginatedUsers }) {
  const role = useCurrentRole();
  const canMutate = role !== 'staff';
  const [users, setUsers] = useState(initialData.items);
  const [total, setTotal] = useState(initialData.total);
  const [pageCount, setPageCount] = useState(initialData.pageCount);
  const [page, setPage] = useState(initialData.page);
  const [limit, setLimit] = useState(initialData.limit);
  const [searchInput, setSearchInput] = useState('');
  const [search, setSearch] = useState('');
  const [statusTab, setStatusTab] = useState('');
  const [counts, setCounts] = useState<StatusCounts>(initialData.statusCounts ?? EMPTY_COUNTS);
  const [loading, setLoading] = useState(false);
  const [adjustAmount, setAdjustAmount] = useState<Record<string, string>>({});

  async function fetchList() {
    const params = new URLSearchParams({ page: String(page), limit: String(limit) });
    if (search) params.set('search', search);
    if (statusTab) params.set('status', statusTab);
    setLoading(true);
    try {
      const res = await fetch(`/api/admin/users?${params.toString()}`, { cache: 'no-store' });
      if (res.ok) {
        const data: PaginatedUsers = await res.json();
        setUsers(data.items);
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

  async function toggleBan(user: AdminUser) {
    await fetch(`/api/admin/users/${user.id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ isBanned: !user.isBanned }),
    });
    fetchList();
  }

  async function adjustBalance(user: AdminUser) {
    const amount = Number(adjustAmount[user.id]);
    if (!amount) return;
    await fetch(`/api/admin/users/${user.id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ balanceAdjustmentCents: Math.round(amount * 100) }),
    });
    setAdjustAmount((prev) => ({ ...prev, [user.id]: '' }));
    fetchList();
  }

  return (
    <div className="flex h-full min-h-0 flex-1 flex-col rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
      <div className="mb-4 flex shrink-0 flex-wrap items-center justify-between gap-3">
        <TabBar
          tabs={[
            { ...TABS[0], count: counts.all },
            { ...TABS[1], count: counts.active },
            { ...TABS[2], count: counts.banned },
          ]}
          active={statusTab}
          onChange={handleTabChange}
        />
        <div className="flex items-center gap-2">
          <SearchInput value={searchInput} onChange={setSearchInput} onSubmit={handleSearchSubmit} onClear={handleClearSearch} placeholder="Search by email..." />
          <a
            href={`/api/admin/users/export?${new URLSearchParams({ ...(search ? { search } : {}), ...(statusTab ? { status: statusTab } : {}) }).toString()}`}
            className="shrink-0 rounded-lg border border-slate-200 px-3.5 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
          >
            Export CSV
          </a>
        </div>
      </div>

      <div className="relative min-h-0 flex-1 overflow-auto">
        {loading && <LoadingOverlay />}
        <table className="w-full min-w-[900px] text-sm">
          <thead className="sticky top-0 z-10 bg-white text-left text-xs uppercase tracking-wide text-slate-400">
            <tr>
              <th className="pb-2 font-medium">Email</th>
              <th className="pb-2 font-medium">Balance</th>
              <th className="pb-2 font-medium">Rental limit</th>
              <th className="pb-2 font-medium">Status</th>
              <th className="pb-2 font-medium">Adjust balance</th>
              <th className="pb-2 font-medium" />
            </tr>
          </thead>
          <tbody>
            {users.map((u) => (
              <tr key={u.id} className="border-t border-slate-100">
                <td className="py-2 text-slate-900">{u.email}</td>
                <td className="py-2 text-slate-600">{formatPrice(u.balanceCents)}</td>
                <td className="py-2 text-slate-600">{u.rentalLimit}</td>
                <td className="py-2">
                  <span
                    className={`rounded-full px-2 py-0.5 text-xs font-medium ${
                      u.isBanned ? 'bg-rose-50 text-rose-600' : 'bg-emerald-50 text-emerald-600'
                    }`}
                  >
                    {u.isBanned ? 'Banned' : 'Active'}
                  </span>
                </td>
                <td className="py-2">
                  {canMutate ? (
                    <>
                      <input
                        type="number"
                        step="0.01"
                        placeholder="+/- USD"
                        value={adjustAmount[u.id] ?? ''}
                        onChange={(e) => setAdjustAmount((prev) => ({ ...prev, [u.id]: e.target.value }))}
                        className="w-24 rounded-lg border border-slate-200 bg-white px-2 py-1 text-slate-900"
                      />
                      <button
                        onClick={() => adjustBalance(u)}
                        title="Apply"
                        aria-label="Apply balance adjustment"
                        className="ml-1 rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-emerald-600"
                      >
                        <CheckIcon width={15} height={15} />
                      </button>
                    </>
                  ) : (
                    <span className="text-xs text-slate-400">View only</span>
                  )}
                </td>
                <td className="py-2 text-right">
                  {canMutate && (
                    <button
                      onClick={() => toggleBan(u)}
                      title={u.isBanned ? 'Unban' : 'Ban'}
                      aria-label={u.isBanned ? 'Unban' : 'Ban'}
                      className={`rounded-lg p-1.5 hover:bg-slate-100 ${u.isBanned ? 'text-slate-400 hover:text-emerald-600' : 'text-slate-400 hover:text-rose-600'}`}
                    >
                      <BanIcon width={15} height={15} />
                    </button>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        {users.length === 0 && <p className="py-8 text-center text-sm text-slate-400">No users found.</p>}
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
