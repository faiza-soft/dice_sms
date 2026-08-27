'use client';

import { useState } from 'react';

interface Admin {
  id: string;
  email: string;
  createdAt: string;
}

interface Settings {
  siteName: string;
  supportEmail: string;
  admins: Admin[];
}

export function AdminSettingsClient({
  initialSettings,
  currentAdminId,
}: {
  initialSettings: Settings;
  currentAdminId: string | null;
}) {
  const [siteName, setSiteName] = useState(initialSettings.siteName);
  const [supportEmail, setSupportEmail] = useState(initialSettings.supportEmail);
  const [savingGeneral, setSavingGeneral] = useState(false);
  const [generalStatus, setGeneralStatus] = useState<string | null>(null);

  const [admins, setAdmins] = useState(initialSettings.admins);
  const [grantEmail, setGrantEmail] = useState('');
  const [granting, setGranting] = useState(false);
  const [adminError, setAdminError] = useState<string | null>(null);

  async function handleSaveGeneral(e: React.FormEvent) {
    e.preventDefault();
    setSavingGeneral(true);
    setGeneralStatus(null);
    try {
      const res = await fetch('/api/admin/settings', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ siteName, supportEmail }),
      });
      const data = await res.json();
      setGeneralStatus(res.ok ? 'Saved.' : (data.message ?? 'Could not save.'));
    } finally {
      setSavingGeneral(false);
    }
  }

  async function handleGrant(e: React.FormEvent) {
    e.preventDefault();
    setAdminError(null);
    setGranting(true);
    try {
      const res = await fetch('/api/admin/settings/admins', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: grantEmail }),
      });
      const data = await res.json();
      if (!res.ok) {
        setAdminError(data.message ?? 'Could not grant admin access.');
        return;
      }
      setAdmins((prev) => [...prev, data]);
      setGrantEmail('');
    } finally {
      setGranting(false);
    }
  }

  async function handleRevoke(id: string) {
    setAdminError(null);
    const res = await fetch(`/api/admin/settings/admins/${id}`, { method: 'DELETE' });
    const data = await res.json();
    if (!res.ok) {
      setAdminError(data.message ?? 'Could not remove admin access.');
      return;
    }
    setAdmins(data);
  }

  return (
    <div className="max-w-2xl space-y-4">
      <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
        <h2 className="text-sm font-semibold text-slate-900">General</h2>
        <form onSubmit={handleSaveGeneral} className="mt-4 space-y-4">
          <div>
            <label className="mb-1 block text-sm text-slate-600">Site name</label>
            <input
              value={siteName}
              onChange={(e) => setSiteName(e.target.value)}
              maxLength={100}
              className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-indigo-500/30"
            />
          </div>
          <div>
            <label className="mb-1 block text-sm text-slate-600">Support email / contact</label>
            <input
              value={supportEmail}
              onChange={(e) => setSupportEmail(e.target.value)}
              maxLength={200}
              className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-indigo-500/30"
            />
          </div>
          {generalStatus && <p className="text-sm text-slate-600">{generalStatus}</p>}
          <button
            type="submit"
            disabled={savingGeneral}
            className="rounded-lg bg-indigo-600 px-4 py-2 text-sm font-medium text-white hover:bg-indigo-500 disabled:opacity-50"
          >
            {savingGeneral ? 'Saving…' : 'Save'}
          </button>
        </form>
      </div>

      <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
        <h2 className="text-sm font-semibold text-slate-900">Admin team</h2>
        <p className="mt-1 text-xs text-slate-500">
          Anyone granted here gets full admin access — same as every other admin (no per-admin permission levels).
        </p>

        <div className="mt-3 divide-y divide-slate-100">
          {admins.map((admin) => (
            <div key={admin.id} className="flex items-center justify-between py-2.5 text-sm">
              <span className="text-slate-900">{admin.email}</span>
              <button
                onClick={() => handleRevoke(admin.id)}
                disabled={admin.id === currentAdminId}
                className="text-xs font-medium text-slate-400 hover:text-rose-600 disabled:cursor-not-allowed disabled:opacity-40"
                title={admin.id === currentAdminId ? "You can't remove your own admin access" : undefined}
              >
                Remove
              </button>
            </div>
          ))}
          {admins.length === 0 && <p className="py-3 text-sm text-slate-400">No admins yet.</p>}
        </div>

        <form onSubmit={handleGrant} className="mt-4 flex items-center gap-2">
          <input
            type="email"
            required
            value={grantEmail}
            onChange={(e) => setGrantEmail(e.target.value)}
            placeholder="existing-user@example.com"
            className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-indigo-500/30"
          />
          <button
            type="submit"
            disabled={granting}
            className="shrink-0 rounded-lg bg-indigo-600 px-3.5 py-2 text-sm font-medium text-white hover:bg-indigo-500 disabled:opacity-50"
          >
            {granting ? 'Granting…' : 'Grant admin'}
          </button>
        </form>
        {adminError && <p className="mt-2 text-sm text-rose-600">{adminError}</p>}
        <p className="mt-2 text-xs text-slate-400">
          They must already have a DiceSMS account — this promotes an existing user, it doesn't send an invite email.
        </p>
      </div>
    </div>
  );
}
