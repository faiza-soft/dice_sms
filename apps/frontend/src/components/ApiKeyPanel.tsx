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
      <dt className="text-white/50">API key</dt>
      <dd className="mt-1">
        {apiKey ? (
          <p className="font-mono text-xs break-all bg-white/5 rounded p-2">{apiKey}</p>
        ) : (
          <p className="text-white/40 text-xs mb-2">
            Regenerating shows the key once — copy it immediately, it can&apos;t be viewed again.
          </p>
        )}
        <button
          onClick={handleGenerate}
          disabled={loading}
          className="mt-2 rounded border border-white/20 px-3 py-1.5 text-xs disabled:opacity-50"
        >
          {loading ? 'Generating…' : apiKey ? 'Regenerate' : 'Generate API key'}
        </button>
      </dd>
    </div>
  );
}
