'use client';

import { useEffect, useState } from 'react';
import { BanIcon, CheckIcon, SearchIcon, XIcon } from '../icons';
import { TablePagination } from '../TablePagination';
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

interface PaginatedUsers {
  items: AdminUser[];
  total: number;
  page: number;
  limit: number;
  pageCount: number;
}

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
  const [loading, setLoading] = useState(false);
  const [adjustAmount, setAdjustAmount] = useState<Record<string, string>>({});

  async function fetchList() {
    const params = new URLSearchParams({ page: String(page), limit: String(limit) });
    if (search) params.set('search', search);
    setLoading(true);
    try {
      const res = await fetch(`/api/admin/users?${params.toString()}`, { cache: 'no-store' });
      if (res.ok) {
        const data: PaginatedUsers = await res.json();
        setUsers(data.items);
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
    <div className="flex h-[calc(100vh-104px)] flex-col rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
      <div className="mb-4 flex shrink-0 items-center justify-between">
        <form onSubmit={handleSearchSubmit} className="flex items-center gap-2">
          <div className="relative w-64">
            <input
              type="text"
              placeholder="Search by email..."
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
        <a
          href={`/api/admin/users/export${search ? `?search=${encodeURIComponent(search)}` : ''}`}
          className="rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
        >
          Export CSV
        </a>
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
