'use client';

import { useState } from 'react';
import { formatPrice } from '@/lib/format';

interface AdminProvider {
  id: string;
  providerName: string;
  liveBalanceCents: number;
  priority: number;
  isActive: boolean;
  healthStatus: string;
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
    <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
      <h2 className="mb-4 text-sm font-semibold text-slate-900">Providers</h2>
      <div className="overflow-x-auto">
      <table className="w-full text-sm">
        <thead className="text-left text-xs uppercase tracking-wide text-slate-400">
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
                <button onClick={() => toggleActive(p)} className="text-xs font-medium text-indigo-600 hover:underline">
                  {p.isActive ? 'Deactivate' : 'Activate'}
                </button>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      </div>
    </div>
  );
}
