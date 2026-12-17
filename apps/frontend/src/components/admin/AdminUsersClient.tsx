'use client';

import { useState } from 'react';
import { BanIcon, CheckIcon } from '../icons';
import { TablePagination } from '../TablePagination';
import { ToggleSwitch } from '../ToggleSwitch';
import { SearchInput } from '../SearchInput';
import { LoadingOverlay } from '../LoadingOverlay';
import { DashboardPageHeader } from '../DashboardPageHeader';
import { useCurrentRole } from '@/hooks/useCurrentRole';
import { usePaginatedList } from '@/hooks/usePaginatedList';
import { formatPrice } from '@/lib/format';
import { mutate } from '@/lib/mutate';
import { Paginated } from '@/lib/pagination';

interface AdminUser {
  id: string;
  email: string;
  balanceCents: number;
  rentalLimit: number;
  isBanned: boolean;
  showProviderCode: boolean;
  createdAt: string;
}

export function AdminUsersClient({ initialData }: { initialData: Paginated<AdminUser> }) {
  const role = useCurrentRole();
  const canMutate = role !== 'staff';
  const {
    items: users,
    total,
    pageCount,
    page,
    setPage,
    limit,
    setLimit,
    search,
    searchInput,
    setSearchInput,
    submitSearch,
    clearSearch,
    loading,
    refetch: fetchList,
  } = usePaginatedList<AdminUser>('/api/admin/users', initialData);
  const [adjustAmount, setAdjustAmount] = useState<Record<string, string>>({});

  async function toggleBan(user: AdminUser) {
    try {
      await mutate(
        `/api/admin/users/${user.id}`,
        {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ isBanned: !user.isBanned }),
        },
        {
          loading: user.isBanned ? 'Unbanning…' : 'Banning…',
          success: user.isBanned ? 'Unbanned.' : 'Banned.',
        },
      );
    } catch {
      return;
    }
    fetchList({ silent: true });
  }

  async function toggleProviderCode(user: AdminUser) {
    const next = !user.showProviderCode;
    try {
      await mutate(
        `/api/admin/users/${user.id}`,
        {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ showProviderCode: next }),
        },
        { loading: 'Saving…', success: next ? 'This user now sees provider codes.' : 'Provider codes hidden from this user.' },
      );
    } catch {
      return;
    }
    fetchList({ silent: true });
  }

  async function adjustBalance(user: AdminUser) {
    const amount = Number(adjustAmount[user.id]);
    if (!amount) return;
    try {
      await mutate(
        `/api/admin/users/${user.id}`,
        {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ balanceAdjustmentCents: Math.round(amount * 100) }),
        },
        { loading: 'Adjusting balance…', success: 'Balance adjusted.' },
      );
    } catch {
      return;
    }
    setAdjustAmount((prev) => ({ ...prev, [user.id]: '' }));
    fetchList({ silent: true });
  }

  return (
    <div className="flex h-full flex-col">
      <DashboardPageHeader title="Users" subtitle="Every registered account — search, ban, and adjust balances." />

      <div className="mb-4 flex shrink-0 items-center gap-2">
        <SearchInput value={searchInput} onChange={setSearchInput} onSubmit={submitSearch} onClear={clearSearch} placeholder="Search by email..." />
        <a
          href={`/api/admin/users/export?${new URLSearchParams(search ? { search } : {}).toString()}`}
          className="shrink-0 rounded-lg border border-slate-200 px-3.5 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
        >
          Export CSV
        </a>
      </div>

      <div className="flex h-full min-h-0 flex-1 flex-col rounded-2xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900">
        <p className="mb-1 shrink-0 text-xs text-slate-400 sm:hidden dark:text-slate-500">Swipe the table to see more →</p>
        <div className="relative min-h-0 flex-1 overflow-auto">
          {loading && <LoadingOverlay />}
          <table className="w-full min-w-[900px] text-sm">
            <thead className="sticky top-0 z-10 bg-white text-left text-xs uppercase tracking-wide text-slate-400 dark:bg-slate-900 dark:text-slate-500">
              <tr>
                <th className="pb-2 font-medium">Email</th>
                <th className="pb-2 font-medium">Balance</th>
                <th className="pb-2 font-medium">Rental limit</th>
                <th className="pb-2 font-medium">Status</th>
                <th className="pb-2 font-medium">Show provider code</th>
                <th className="pb-2 font-medium">Adjust balance</th>
                <th className="pb-2 font-medium" />
              </tr>
            </thead>
            <tbody>
              {users.map((u) => (
                <tr key={u.id} className="border-t border-slate-100 dark:border-slate-800">
                  <td className="py-2 text-slate-900 dark:text-slate-100">{u.email}</td>
                  <td className="py-2 text-slate-600 dark:text-slate-400">{formatPrice(u.balanceCents)}</td>
                  <td className="py-2 text-slate-600 dark:text-slate-400">{u.rentalLimit}</td>
                  <td className="py-2">
                    <span
                      className={`rounded-full px-2 py-0.5 text-xs font-medium ${
                        u.isBanned
                          ? 'bg-rose-50 text-rose-600 dark:bg-rose-500/10 dark:text-rose-400'
                          : 'bg-emerald-50 text-emerald-600 dark:bg-emerald-500/10 dark:text-emerald-400'
                      }`}
                    >
                      {u.isBanned ? 'Banned' : 'Active'}
                    </span>
                  </td>
                  <td className="py-2">
                    <ToggleSwitch
                      checked={u.showProviderCode}
                      disabled={!canMutate}
                      onChange={() => toggleProviderCode(u)}
                      label={`Show provider code to ${u.email}`}
                    />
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
                          className="w-24 rounded-lg border border-slate-200 bg-white px-2 py-1 text-slate-900 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
                        />
                        <button
                          onClick={() => adjustBalance(u)}
                          title="Apply"
                          aria-label="Apply balance adjustment"
                          className="ml-1 rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-emerald-600 dark:text-slate-500 dark:hover:bg-slate-800 dark:hover:text-emerald-400"
                        >
                          <CheckIcon width={15} height={15} />
                        </button>
                      </>
                    ) : (
                      <span className="text-xs text-slate-400 dark:text-slate-500">View only</span>
                    )}
                  </td>
                  <td className="py-2 text-right">
                    {canMutate && (
                      <button
                        onClick={() => toggleBan(u)}
                        title={u.isBanned ? 'Unban' : 'Ban'}
                        aria-label={u.isBanned ? 'Unban' : 'Ban'}
                        className={`rounded-lg p-1.5 hover:bg-slate-100 dark:hover:bg-slate-800 ${
                          u.isBanned
                            ? 'text-slate-400 hover:text-emerald-600 dark:text-slate-500 dark:hover:text-emerald-400'
                            : 'text-slate-400 hover:text-rose-600 dark:text-slate-500 dark:hover:text-rose-400'
                        }`}
                      >
                        <BanIcon width={15} height={15} />
                      </button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          {users.length === 0 && <p className="py-8 text-center text-sm text-slate-400 dark:text-slate-500">No users found.</p>}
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
