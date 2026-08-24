'use client';

import { useState } from 'react';

interface AdminService {
  id: string;
  name: string;
  code: string;
  basePriceCents: number;
  isActive: boolean;
}

function formatPrice(cents: number) {
  return `$${(cents / 100).toFixed(2)}`;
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
      <table className="w-full text-sm mb-8">
        <thead className="text-left text-white/50">
          <tr>
            <th className="pb-2">Name</th>
            <th className="pb-2">Code</th>
            <th className="pb-2">Price</th>
            <th className="pb-2">Active</th>
            <th className="pb-2" />
          </tr>
        </thead>
        <tbody>
          {services.map((s) => (
            <tr key={s.id} className="border-t border-white/10">
              <td className="py-2">{s.name}</td>
              <td className="py-2 font-mono">{s.code}</td>
              <td className="py-2">{formatPrice(s.basePriceCents)}</td>
              <td className="py-2">{s.isActive ? 'Yes' : 'No'}</td>
              <td className="py-2 text-right">
                <button onClick={() => toggleActive(s)} className="underline text-white/60">
                  {s.isActive ? 'Disable' : 'Enable'}
                </button>
              </td>
            </tr>
          ))}
        </tbody>
      </table>

      <h2 className="text-lg font-semibold mb-3">Add New Service</h2>
      <form onSubmit={handleCreate} className="grid grid-cols-2 gap-3 max-w-xl text-sm">
        <input
          placeholder="Name (e.g. WhatsApp)"
          required
          value={form.name}
          onChange={(e) => setForm({ ...form, name: e.target.value })}
          className="rounded border border-white/20 bg-transparent px-3 py-2"
        />
        <input
          placeholder="Code (e.g. wa)"
          required
          value={form.code}
          onChange={(e) => setForm({ ...form, code: e.target.value })}
          className="rounded border border-white/20 bg-transparent px-3 py-2"
        />
        <input
          placeholder="Retail price (USD)"
          type="number"
          step="0.01"
          required
          value={form.basePriceCents}
          onChange={(e) => setForm({ ...form, basePriceCents: e.target.value })}
          className="rounded border border-white/20 bg-transparent px-3 py-2"
        />
        <input
          placeholder="Provider's native service code"
          required
          value={form.providerServiceCode}
          onChange={(e) => setForm({ ...form, providerServiceCode: e.target.value })}
          className="rounded border border-white/20 bg-transparent px-3 py-2"
        />
        <input
          placeholder="Provider wholesale cost (USD)"
          type="number"
          step="0.01"
          required
          value={form.providerCostCents}
          onChange={(e) => setForm({ ...form, providerCostCents: e.target.value })}
          className="rounded border border-white/20 bg-transparent px-3 py-2"
        />
        <button type="submit" className="rounded bg-white text-black px-4 py-2 font-medium">
          Add Service
        </button>
      </form>
      {error && <p className="text-red-400 text-sm mt-2">{error}</p>}
    </div>
  );
}
