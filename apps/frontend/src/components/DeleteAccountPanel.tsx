'use client';

import { useRouter } from 'next/navigation';
import { useState } from 'react';

export function DeleteAccountPanel() {
  const router = useRouter();
  const [confirming, setConfirming] = useState(false);
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  async function handleDelete(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const res = await fetch('/api/auth/delete-account', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ password }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(data.message ?? 'Incorrect password.');
        return;
      }
      try {
        await fetch('/api/auth/logout', { method: 'POST' });
      } catch {
        // best-effort — the account is already deleted, still leave the page
      }
      router.push('/login');
    } catch {
      setError('Could not reach the server. Please try again.');
    } finally {
      setLoading(false);
    }
  }

  if (!confirming) {
    return (
      <button
        onClick={() => setConfirming(true)}
        className="rounded-lg border border-rose-200 px-3 py-1.5 text-xs font-medium text-rose-600 hover:bg-rose-50 dark:border-rose-500/30 dark:text-rose-400 dark:hover:bg-rose-500/10"
      >
        Delete account
      </button>
    );
  }

  return (
    <form onSubmit={handleDelete} className="max-w-sm space-y-2 rounded-lg border border-rose-200 bg-rose-50 p-3 text-xs dark:border-rose-500/30 dark:bg-rose-500/10">
      <p className="font-medium text-rose-700 dark:text-rose-400">
        This deactivates your account and signs you out everywhere. Your rental and payment history is kept for
        records — it is not erased.
      </p>
      <input
        type="password"
        placeholder="Confirm your password"
        required
        value={password}
        onChange={(e) => setPassword(e.target.value)}
        className="w-full rounded-lg border border-rose-200 bg-white px-3 py-1.5 text-slate-900 dark:border-rose-500/30 dark:bg-slate-900 dark:text-slate-100"
      />
      {error && <p className="text-rose-600 dark:text-rose-400">{error}</p>}
      <div className="flex gap-2">
        <button
          type="submit"
          disabled={loading}
          className="rounded-lg bg-rose-600 px-3 py-1.5 font-medium text-white hover:bg-rose-500 disabled:opacity-50"
        >
          {loading ? 'Deleting…' : 'Permanently delete'}
        </button>
        <button
          type="button"
          onClick={() => {
            setConfirming(false);
            setPassword('');
            setError(null);
          }}
          className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300 dark:hover:bg-slate-800"
        >
          Cancel
        </button>
      </div>
    </form>
  );
}
