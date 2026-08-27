'use client';

import { useState } from 'react';

export function ApiKeyPanel() {
  const [apiKey, setApiKey] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  async function handleGenerate() {
    setLoading(true);
    try {
      const res = await fetch('/api/me/api-key', { method: 'POST' });
      const data = await res.json();
      if (res.ok) setApiKey(data.apiKey);
    } finally {
      setLoading(false);
    }
  }

  return (
    <div>
      <dt className="text-slate-500">API key</dt>
      <dd className="mt-1">
        {apiKey ? (
          <p className="font-mono text-xs break-all bg-slate-50 border border-slate-200 rounded-lg p-2 text-slate-900">{apiKey}</p>
        ) : (
          <p className="text-slate-400 text-xs mb-2">
            Regenerating shows the key once — copy it immediately, it can&apos;t be viewed again.
          </p>
        )}
        <button
          onClick={handleGenerate}
          disabled={loading}
          className="mt-2 rounded-lg border border-slate-200 px-3 py-1.5 text-xs text-slate-700 hover:bg-slate-50 disabled:opacity-50"
        >
          {loading ? 'Generating…' : apiKey ? 'Regenerate' : 'Generate API key'}
        </button>
      </dd>
    </div>
  );
}
