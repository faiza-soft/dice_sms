'use client';

import { useState } from 'react';

/**
 * Genuinely functional — fires a real request at the real stub endpoint from
 * the browser (same-origin as far as the backend's CORS allowlist is
 * concerned, since this page is served from the frontend origin CORS_ORIGIN
 * already allows) and shows the real response, not a canned example.
 */
export function ApiTryItOut({ url, caption }: { url: string; caption: string }) {
  const [apiKey, setApiKey] = useState('');
  const [result, setResult] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [open, setOpen] = useState(false);

  async function handleTry() {
    if (!apiKey.trim()) {
      setOpen(true);
      return;
    }
    setLoading(true);
    setResult(null);
    try {
      const res = await fetch(`${url}${url.includes('?') ? '&' : '?'}api_key=${encodeURIComponent(apiKey.trim())}`);
      const text = await res.text();
      setResult(text);
    } catch {
      setResult('Request failed — check your network connection and try again.');
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="mt-4 flex flex-wrap items-center gap-3">
      {!open ? (
        <button
          type="button"
          onClick={() => setOpen(true)}
          className="rounded-md bg-indigo-600 px-3.5 py-1.5 text-sm font-medium text-white hover:bg-indigo-500"
        >
          Try it out
        </button>
      ) : (
        <div className="flex flex-wrap items-center gap-2">
          <input
            type="text"
            value={apiKey}
            onChange={(e) => setApiKey(e.target.value)}
            placeholder="Your api_key"
            className="rounded-md border border-slate-200 px-2.5 py-1.5 text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-indigo-500/30"
          />
          <button
            type="button"
            onClick={handleTry}
            disabled={loading}
            className="rounded-md bg-indigo-600 px-3.5 py-1.5 text-sm font-medium text-white hover:bg-indigo-500 disabled:opacity-50"
          >
            {loading ? 'Sending…' : 'Send'}
          </button>
        </div>
      )}
      <span className="text-sm text-slate-400">{caption}</span>
      {result !== null && (
        <p className="w-full rounded-md bg-slate-50 px-3 py-2 font-mono text-xs text-slate-700">{result}</p>
      )}
    </div>
  );
}
