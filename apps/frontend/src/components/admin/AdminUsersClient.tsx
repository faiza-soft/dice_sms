'use client';

import { useState } from 'react';

interface AdminUser {
  id: string;
  email: string;
  balanceCents: number;
  rentalLimit: number;
  isBanned: boolean;
  createdAt: string;
}

function formatPrice(cents: number) {
  return `$${(cents / 100).toFixed(2)}`;
}

export function AdminUsersClient({ initialUsers }: { initialUsers: AdminUser[] }) {
  const [users, setUsers] = useState(initialUsers);
  const [adjustAmount, setAdjustAmount] = useState<Record<string, string>>({});

  async function refresh() {
    const res = await fetch('/api/admin/users', { cache: 'no-store' });
    if (res.ok) setUsers(await res.json());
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
    <table className="w-full text-sm">
      <thead className="text-left text-white/50">
        <tr>
          <th className="pb-2">Email</th>
          <th className="pb-2">Balance</th>
          <th className="pb-2">Rental limit</th>
          <th className="pb-2">Status</th>
          <th className="pb-2">Adjust balance</th>
          <th className="pb-2" />
        </tr>
      </thead>
      <tbody>
        {users.map((u) => (
          <tr key={u.id} className="border-t border-white/10">
            <td className="py-2">{u.email}</td>
            <td className="py-2">{formatPrice(u.balanceCents)}</td>
            <td className="py-2">{u.rentalLimit}</td>
            <td className="py-2">{u.isBanned ? 'Banned' : 'Active'}</td>
            <td className="py-2">
              <input
                type="number"
                step="0.01"
                placeholder="+/- USD"
                value={adjustAmount[u.id] ?? ''}
                onChange={(e) => setAdjustAmount((prev) => ({ ...prev, [u.id]: e.target.value }))}
                className="w-24 rounded border border-white/20 bg-transparent px-2 py-1"
              />
              <button onClick={() => adjustBalance(u)} className="ml-2 underline text-white/60">
                Apply
              </button>
            </td>
            <td className="py-2 text-right">
              <button onClick={() => toggleBan(u)} className="underline text-white/60">
                {u.isBanned ? 'Unban' : 'Ban'}
              </button>
            </td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}
