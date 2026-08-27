'use client';

import { useState } from 'react';
import { formatPrice } from '@/lib/format';

interface AdminService {
  id: string;
  name: string;
  code: string;
  basePriceCents: number;
  isActive: boolean;
}

export function AdminServicesClient({ initialServices }: { initialServices: AdminService[] }) {
  const [services, setServices] = useState(initialServices);
  const [form, setForm] = useState({
    name: '',
    code: '',
    basePriceCents: '',
    providerServiceCode: '',
    providerCostCents: '',
  });
  const [error, setError] = useState<string | null>(null);

  async function refresh() {
    const res = await fetch('/api/admin/services', { cache: 'no-store' });
    if (res.ok) setServices(await res.json());
  }

  async function handleCreate(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    const res = await fetch('/api/admin/services', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name: form.name,
        code: form.code,
        basePriceCents: Math.round(Number(form.basePriceCents) * 100),
        providerServiceCode: form.providerServiceCode,
        providerCostCents: Math.round(Number(form.providerCostCents) * 100),
      }),
    });
    const data = await res.json();
    if (!res.ok) {
      setError(data.message ?? 'Could not create the service.');
      return;
    }
    setForm({ name: '', code: '', basePriceCents: '', providerServiceCode: '', providerCostCents: '' });
    refresh();
  }

  async function toggleActive(service: AdminService) {
    await fetch(`/api/admin/services/${service.id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ isActive: !service.isActive }),
    });
    refresh();
  }

  return (
    <div>
      <div className="mb-8 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
        <h2 className="mb-4 text-sm font-semibold text-slate-900">Services &amp; Pricing</h2>
        <div className="overflow-x-auto">
        <table className="w-full text-sm">
          <thead className="text-left text-xs uppercase tracking-wide text-slate-400">
            <tr>
              <th className="pb-2 font-medium">Name</th>
              <th className="pb-2 font-medium">Code</th>
              <th className="pb-2 font-medium">Price</th>
              <th className="pb-2 font-medium">Active</th>
              <th className="pb-2 font-medium" />
            </tr>
          </thead>
          <tbody>
            {services.map((s) => (
              <tr key={s.id} className="border-t border-slate-100">
                <td className="py-2 text-slate-900">{s.name}</td>
                <td className="py-2 font-mono text-slate-600">{s.code}</td>
                <td className="py-2 text-slate-600">{formatPrice(s.basePriceCents)}</td>
                <td className="py-2">
                  <span
                    className={`rounded-full px-2 py-0.5 text-xs font-medium ${
                      s.isActive ? 'bg-emerald-50 text-emerald-600' : 'bg-slate-100 text-slate-500'
                    }`}
                  >
                    {s.isActive ? 'Active' : 'Disabled'}
                  </span>
                </td>
                <td className="py-2 text-right">
                  <button onClick={() => toggleActive(s)} className="text-xs font-medium text-indigo-600 hover:underline">
                    {s.isActive ? 'Disable' : 'Enable'}
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        </div>
      </div>

      <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
        <h2 className="mb-3 text-sm font-semibold text-slate-900">Add New Service</h2>
        <form onSubmit={handleCreate} className="grid grid-cols-2 gap-3 max-w-xl text-sm">
          <input
            placeholder="Name (e.g. WhatsApp)"
            required
            value={form.name}
            onChange={(e) => setForm({ ...form, name: e.target.value })}
            className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-slate-900"
          />
          <input
            placeholder="Code (e.g. wa)"
            required
            value={form.code}
            onChange={(e) => setForm({ ...form, code: e.target.value })}
            className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-slate-900"
          />
          <input
            placeholder="Retail price (USD)"
            type="number"
            step="0.01"
            required
            value={form.basePriceCents}
            onChange={(e) => setForm({ ...form, basePriceCents: e.target.value })}
            className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-slate-900"
          />
          <input
            placeholder="Provider's native service code"
            required
            value={form.providerServiceCode}
            onChange={(e) => setForm({ ...form, providerServiceCode: e.target.value })}
            className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-slate-900"
          />
          <input
            placeholder="Provider wholesale cost (USD)"
            type="number"
            step="0.01"
            required
            value={form.providerCostCents}
            onChange={(e) => setForm({ ...form, providerCostCents: e.target.value })}
            className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-slate-900"
          />
          <button type="submit" className="rounded-lg bg-indigo-600 text-white px-4 py-2 font-medium hover:bg-indigo-500">
            Add Service
          </button>
        </form>
        {error && <p className="text-rose-600 text-sm mt-2">{error}</p>}
      </div>
    </div>
  );
}
