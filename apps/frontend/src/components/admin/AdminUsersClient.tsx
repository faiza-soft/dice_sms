'use client';

import { useEffect, useState } from 'react';
import { SearchIcon } from '../icons';
import { TablePagination } from '../TablePagination';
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
  const [users, setUsers] = useState(initialData.items);
  const [total, setTotal] = useState(initialData.total);
  const [pageCount, setPageCount] = useState(initialData.pageCount);
  const [page, setPage] = useState(initialData.page);
  const [limit, setLimit] = useState(initialData.limit);
  const [searchInput, setSearchInput] = useState('');
  const [search, setSearch] = useState('');
  const [adjustAmount, setAdjustAmount] = useState<Record<string, string>>({});

  useEffect(() => {
    const t = setTimeout(() => {
      setSearch(searchInput);
      setPage(1);
    }, 300);
    return () => clearTimeout(t);
  }, [searchInput]);

  useEffect(() => {
    const params = new URLSearchParams({ page: String(page), limit: String(limit) });
    if (search) params.set('search', search);
    fetch(`/api/admin/users?${params.toString()}`, { cache: 'no-store' })
      .then((res) => (res.ok ? res.json() : null))
      .then((data: PaginatedUsers | null) => {
        if (!data) return;
        setUsers(data.items);
        setTotal(data.total);
        setPageCount(data.pageCount);
      });
  }, [page, limit, search]);

  async function refresh() {
    const params = new URLSearchParams({ page: String(page), limit: String(limit) });
    if (search) params.set('search', search);
    const res = await fetch(`/api/admin/users?${params.toString()}`, { cache: 'no-store' });
    if (res.ok) {
      const data: PaginatedUsers = await res.json();
      setUsers(data.items);
      setTotal(data.total);
      setPageCount(data.pageCount);
    }
  }

  async function toggleBan(user: AdminUser) {
    await fetch(`/api/admin/users/${user.id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ isBanned: !user.isBanned }),
    });
    refresh();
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
    refresh();
  }

  return (
    <div className="flex h-[calc(100vh-104px)] flex-col rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
      <div className="mb-4 flex shrink-0 items-center justify-between">
        <h2 className="text-sm font-semibold text-slate-900">Users</h2>
        <div className="relative w-64">
          <SearchIcon className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" width={14} height={14} />
          <input
            type="text"
            placeholder="Search by email..."
            value={searchInput}
            onChange={(e) => setSearchInput(e.target.value)}
            className="w-full rounded-lg border border-slate-200 bg-slate-50 py-1.5 pl-8 pr-3 text-xs text-slate-700 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-indigo-500/30"
          />
        </div>
      </div>

      <div className="min-h-0 flex-1 overflow-auto">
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
                  <input
                    type="number"
                    step="0.01"
                    placeholder="+/- USD"
                    value={adjustAmount[u.id] ?? ''}
                    onChange={(e) => setAdjustAmount((prev) => ({ ...prev, [u.id]: e.target.value }))}
                    className="w-24 rounded-lg border border-slate-200 bg-white px-2 py-1 text-slate-900"
                  />
                  <button onClick={() => adjustBalance(u)} className="ml-2 text-xs font-medium text-indigo-600 hover:underline">
                    Apply
                  </button>
                </td>
                <td className="py-2 text-right">
                  <button onClick={() => toggleBan(u)} className="text-xs font-medium text-slate-500 hover:text-rose-600">
                    {u.isBanned ? 'Unban' : 'Ban'}
                  </button>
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
