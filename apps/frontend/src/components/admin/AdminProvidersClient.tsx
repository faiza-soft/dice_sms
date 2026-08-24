'use client';

import { useState } from 'react';

interface AdminProvider {
  id: string;
  providerName: string;
  liveBalanceCents: number;
  priority: number;
  isActive: boolean;
  healthStatus: string;
}

function formatPrice(cents: number) {
  return `$${(cents / 100).toFixed(2)}`;
}

export function AdminProvidersClient({ initialProviders }: { initialProviders: AdminProvider[] }) {
  const [providers, setProviders] = useState(initialProviders);

  async function refresh() {
    const res = await fetch('/api/admin/providers', { cache: 'no-store' });
    if (res.ok) setProviders(await res.json());
  }

  async function toggleActive(provider: AdminProvider) {
    await fetch(`/api/admin/providers/${provider.id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ isActive: !provider.isActive }),
    });
    refresh();
  }

  return (
    <table className="w-full text-sm">
      <thead className="text-left text-white/50">
        <tr>
          <th className="pb-2">Provider</th>
          <th className="pb-2">Live balance</th>
          <th className="pb-2">Priority</th>
          <th className="pb-2">Health</th>
          <th className="pb-2">Active</th>
          <th className="pb-2" />
        </tr>
      </thead>
      <tbody>
        {providers.map((p) => (
          <tr key={p.id} className="border-t border-white/10">
            <td className="py-2 capitalize">{p.providerName}</td>
            <td className="py-2">{formatPrice(p.liveBalanceCents)}</td>
            <td className="py-2">{p.priority}</td>
            <td className="py-2">{p.healthStatus}</td>
            <td className="py-2">{p.isActive ? 'Yes' : 'No'}</td>
            <td className="py-2 text-right">
              <button onClick={() => toggleActive(p)} className="underline text-white/60">
                {p.isActive ? 'Deactivate' : 'Activate'}
              </button>
            </td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}
