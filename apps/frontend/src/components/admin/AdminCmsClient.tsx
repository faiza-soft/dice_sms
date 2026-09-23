'use client';

import { useState } from 'react';
import { useCurrentRole } from '@/hooks/useCurrentRole';

interface Banner {
  message: string;
  isEnabled: boolean;
}

export function AdminCmsClient({ initialBanner }: { initialBanner: Banner }) {
  const role = useCurrentRole();
  const canMutate = role !== 'staff';
  const [message, setMessage] = useState(initialBanner.message);
  const [isEnabled, setIsEnabled] = useState(initialBanner.isEnabled);
  const [saving, setSaving] = useState(false);
  const [status, setStatus] = useState<string | null>(null);

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    setStatus(null);
    try {
      const res = await fetch('/api/admin/cms/banner', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ message, isEnabled }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setStatus(data.message ?? 'Could not save the banner.');
        return;
      }
      setStatus('Saved.');
    } catch {
      setStatus('Could not reach the server. Please try again.');
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="max-w-2xl rounded-2xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900">
      <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">Announcement banner</h2>
      <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
        Shown at the top of every page — public site, dashboard, and admin — while enabled. Use it for
        incident/maintenance notices.
      </p>

      {canMutate ? (
        <form onSubmit={handleSave} className="mt-4 space-y-4">
          <div>
            <label className="mb-1 block text-sm text-slate-600 dark:text-slate-400">Message</label>
            <textarea
              rows={3}
              maxLength={500}
              value={message}
              onChange={(e) => setMessage(e.target.value)}
              placeholder="e.g. Scheduled maintenance tonight 11pm–1am UTC — rentals may be briefly unavailable."
              className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-indigo-500/30 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
            />
          </div>

          <label className="flex items-center gap-2 text-sm text-slate-700 dark:text-slate-300">
            <input
              type="checkbox"
              checked={isEnabled}
              onChange={(e) => setIsEnabled(e.target.checked)}
              className="h-4 w-4 rounded border-slate-300 dark:border-slate-600 dark:bg-slate-900"
            />
            Show this banner site-wide
          </label>

          {status && <p className="text-sm text-slate-600 dark:text-slate-400">{status}</p>}

          <button
            type="submit"
            disabled={saving}
            className="rounded-lg bg-indigo-600 px-4 py-2 text-sm font-medium text-white hover:bg-indigo-500 disabled:opacity-50"
          >
            {saving ? 'Saving…' : 'Save'}
          </button>
        </form>
      ) : (
        <div className="mt-4 space-y-2 text-sm text-slate-600 dark:text-slate-400">
          <p>{message || <span className="italic text-slate-400 dark:text-slate-500">No message set.</span>}</p>
          <p className="text-xs text-slate-400 dark:text-slate-500">
            {isEnabled ? 'Currently shown site-wide.' : 'Currently hidden.'} View only.
          </p>
        </div>
      )}
    </div>
  );
}
