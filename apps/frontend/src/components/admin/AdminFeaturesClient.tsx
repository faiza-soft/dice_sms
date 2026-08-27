'use client';

import { useState } from 'react';

const ICON_OPTIONS = [
  'ShieldIcon',
  'HistoryIcon',
  'MessageSquareIcon',
  'WalletIcon',
  'CodeIcon',
  'LayersIcon',
  'UsersIcon',
  'TrendingUpIcon',
  'LockIcon',
];

interface Feature {
  id: string;
  icon: string;
  title: string;
  body: string;
  sortOrder: number;
  isActive: boolean;
}

export function AdminFeaturesClient({ initialItems }: { initialItems: Feature[] }) {
  const [items, setItems] = useState(initialItems);
  const [form, setForm] = useState({ icon: ICON_OPTIONS[0], title: '', body: '' });
  const [error, setError] = useState<string | null>(null);

  async function refresh() {
    const res = await fetch('/api/admin/features', { cache: 'no-store' });
    if (res.ok) setItems(await res.json());
  }

  async function handleCreate(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    const res = await fetch('/api/admin/features', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(form),
    });
    const data = await res.json();
    if (!res.ok) {
      setError(data.message ?? 'Could not add the feature.');
      return;
    }
    setForm({ icon: ICON_OPTIONS[0], title: '', body: '' });
    refresh();
  }

  async function toggleActive(item: Feature) {
    await fetch(`/api/admin/features/${item.id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ isActive: !item.isActive }),
    });
    refresh();
  }

  async function handleDelete(item: Feature) {
    await fetch(`/api/admin/features/${item.id}`, { method: 'DELETE' });
    refresh();
  }

  return (
    <div>
      <div className="mb-8 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
        <h2 className="mb-4 text-sm font-semibold text-slate-900">Features</h2>
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="text-left text-xs uppercase tracking-wide text-slate-400">
              <tr>
                <th className="pb-2 font-medium">Icon</th>
                <th className="pb-2 font-medium">Title</th>
                <th className="pb-2 font-medium">Active</th>
                <th className="pb-2 font-medium" />
              </tr>
            </thead>
            <tbody>
              {items.map((item) => (
                <tr key={item.id} className="border-t border-slate-100">
                  <td className="py-2 font-mono text-xs text-slate-500">{item.icon}</td>
                  <td className="py-2 text-slate-900">{item.title}</td>
                  <td className="py-2">
                    <span
                      className={`rounded-full px-2 py-0.5 text-xs font-medium ${
                        item.isActive ? 'bg-emerald-50 text-emerald-600' : 'bg-slate-100 text-slate-500'
                      }`}
                    >
                      {item.isActive ? 'Active' : 'Disabled'}
                    </span>
                  </td>
                  <td className="py-2 text-right whitespace-nowrap">
                    <button onClick={() => toggleActive(item)} className="text-xs font-medium text-indigo-600 hover:underline">
                      {item.isActive ? 'Disable' : 'Enable'}
                    </button>
                    <button
                      onClick={() => handleDelete(item)}
                      className="ml-3 text-xs font-medium text-slate-400 hover:text-rose-600"
                    >
                      Delete
                    </button>
                  </td>
                </tr>
              ))}
              {items.length === 0 && (
                <tr>
                  <td colSpan={4} className="py-6 text-center text-sm text-slate-400">
                    No features yet.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
        <h2 className="mb-3 text-sm font-semibold text-slate-900">Add Feature</h2>
        <form onSubmit={handleCreate} className="max-w-xl space-y-3 text-sm">
          <select
            value={form.icon}
            onChange={(e) => setForm({ ...form, icon: e.target.value })}
            className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-slate-900"
          >
            {ICON_OPTIONS.map((name) => (
              <option key={name} value={name}>
                {name}
              </option>
            ))}
          </select>
          <input
            placeholder="Title"
            required
            value={form.title}
            onChange={(e) => setForm({ ...form, title: e.target.value })}
            className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-slate-900"
          />
          <textarea
            placeholder="Body"
            required
            rows={3}
            value={form.body}
            onChange={(e) => setForm({ ...form, body: e.target.value })}
            className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-slate-900"
          />
          <button type="submit" className="rounded-lg bg-indigo-600 px-4 py-2 font-medium text-white hover:bg-indigo-500">
            Add Feature
          </button>
        </form>
        {error && <p className="mt-2 text-sm text-rose-600">{error}</p>}
      </div>
    </div>
  );
}
