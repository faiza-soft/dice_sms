'use client';

import { useState } from 'react';
import { CopyIcon, UndoIcon } from './icons';

export function ApiKeyPanel({ initialHasKey }: { initialHasKey: boolean }) {
  const [apiKey, setApiKey] = useState<string | null>(null);
  const [hasKey, setHasKey] = useState(initialHasKey);
  const [loading, setLoading] = useState(false);
  const [copied, setCopied] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleRegenerate() {
    setLoading(true);
    setCopied(false);
    setError(null);
    try {
      const res = await fetch('/api/me/api-key', { method: 'POST' });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(data.message ?? 'Could not generate a key. Please try again.');
        return;
      }
      setApiKey(data.apiKey);
      setHasKey(true);
    } catch {
      setError('Could not reach the server. Please try again.');
    } finally {
      setLoading(false);
    }
  }

  function handleCopy() {
    if (!apiKey) return;
    navigator.clipboard?.writeText(apiKey).then(() => {
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    });
  }

  return (
    <div>
      <p className="text-sm font-medium text-slate-700 dark:text-slate-300">Live REST API Token</p>
      <div className="mt-1.5 flex items-center gap-2">
        <input
          readOnly
          value={apiKey ?? (hasKey ? '•'.repeat(32) : 'No API key generated yet')}
          className="w-full min-w-0 flex-1 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 font-mono text-sm text-slate-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300"
        />
        <button
          onClick={handleRegenerate}
          disabled={loading}
          className="flex shrink-0 items-center gap-1.5 rounded-lg border border-slate-200 px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
        >
          <UndoIcon width={13} height={13} /> {loading ? 'Generating…' : 'Regenerate'}
        </button>
        <button
          onClick={handleCopy}
          disabled={!apiKey}
          className="flex shrink-0 items-center gap-1.5 rounded-lg bg-indigo-600 px-3 py-2 text-xs font-medium text-white hover:bg-indigo-500 disabled:opacity-40"
        >
          <CopyIcon width={13} height={13} /> {copied ? 'Copied' : 'Copy'}
        </button>
      </div>
      {error ? (
        <p className="mt-1.5 text-xs text-rose-600 dark:text-rose-400">{error}</p>
      ) : (
        <p className="mt-1.5 text-xs text-slate-400 dark:text-slate-500">
          {apiKey
            ? 'Shown once — copy it now, it can’t be viewed again after you leave this page.'
            : hasKey
              ? 'A key exists but is hidden for security — regenerate to get a new one and see it.'
              : 'Regenerate to create your first key.'}
        </p>
      )}
    </div>
  );
}
