'use client';

import { useState } from 'react';
import { ApiCodeBlock } from './ApiCodeBlock';

/** Pretty-prints a JSON response (e.g. getPrices) for readability; any other response is already a single short line, so it's returned as-is. */
function formatResponse(text: string): string[] {
  try {
    return JSON.stringify(JSON.parse(text), null, 2).split('\n');
  } catch {
    return [text || '(empty response)'];
  }
}

interface ParamDef {
  name: string;
  placeholder: string;
  required?: boolean;
}

interface ResultState {
  ok: boolean;
  text: string;
}

/**
 * Genuinely functional — fires a real request at the real stub endpoint from
 * the browser (this page is served from the frontend origin, which the
 * backend's CORS_ORIGIN already allows) and shows the real response, not a
 * canned example.
 *
 * Three states, not two: idle ("Try it out" button) → form (api_key + any
 * endpoint-specific params, e.g. service/id) → result (form replaced
 * entirely by the real response, with a "Try again" link back to idle —
 * matches the request that the form shouldn't linger next to the answer).
 */
export function ApiTryItOut({
  baseUrl,
  action,
  extraParams = [],
  fixedParams = {},
  caption,
}: {
  baseUrl: string;
  action: string;
  extraParams?: ParamDef[];
  /** Params that are always sent with a constant value (e.g. status=8 for cancel) — not user-editable, so not rendered as an input. */
  fixedParams?: Record<string, string>;
  caption: string;
}) {
  const [stage, setStage] = useState<'idle' | 'form' | 'result'>('idle');
  const [apiKey, setApiKey] = useState('');
  const [values, setValues] = useState<Record<string, string>>({});
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState<ResultState | null>(null);

  function reset() {
    setStage('idle');
    setResult(null);
  }

  async function handleSend() {
    const missing = extraParams.find((p) => p.required && !values[p.name]?.trim());
    if (!apiKey.trim() || missing) return;

    setLoading(true);
    try {
      const params = new URLSearchParams({ api_key: apiKey.trim(), action, ...fixedParams });
      for (const p of extraParams) {
        const v = values[p.name]?.trim();
        if (v) params.set(p.name, v);
      }
      const res = await fetch(`${baseUrl}?${params.toString()}`);
      const text = await res.text();
      setResult({ ok: res.ok, text });
      setStage('result');
    } catch {
      setResult({ ok: false, text: 'Request failed — check your network connection and try again.' });
      setStage('result');
    } finally {
      setLoading(false);
    }
  }

  if (stage === 'result' && result) {
    return (
      <div className="mt-4">
        <ApiCodeBlock
          label={result.ok ? '✓ Live response' : '✕ Live response — error'}
          lines={formatResponse(result.text)}
          tone={result.ok ? 'success' : 'error'}
        />
        <button type="button" onClick={reset} className="mt-2 text-xs font-medium text-indigo-600 hover:underline dark:text-indigo-400">
          Try again
        </button>
      </div>
    );
  }

  if (stage === 'form') {
    const canSend = apiKey.trim() && !extraParams.some((p) => p.required && !values[p.name]?.trim());
    return (
      <div className="mt-4 flex flex-wrap items-center gap-2">
        <input
          type="text"
          value={apiKey}
          onChange={(e) => setApiKey(e.target.value)}
          placeholder="Your api_key"
          className="rounded-md border border-slate-200 px-2.5 py-1.5 text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-indigo-500/30 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100 dark:placeholder:text-slate-500"
        />
        {extraParams.map((p) => (
          <input
            key={p.name}
            type="text"
            value={values[p.name] ?? ''}
            onChange={(e) => setValues((v) => ({ ...v, [p.name]: e.target.value }))}
            placeholder={p.placeholder}
            className="rounded-md border border-slate-200 px-2.5 py-1.5 text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-indigo-500/30 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100 dark:placeholder:text-slate-500"
          />
        ))}
        <button
          type="button"
          onClick={handleSend}
          disabled={loading || !canSend}
          className="rounded-md bg-indigo-600 px-3.5 py-1.5 text-sm font-medium text-white hover:bg-indigo-500 disabled:opacity-50"
        >
          {loading ? 'Sending…' : 'Send'}
        </button>
        <button type="button" onClick={reset} className="text-sm text-slate-400 hover:text-slate-600 dark:text-slate-500 dark:hover:text-slate-300">
          Cancel
        </button>
      </div>
    );
  }

  return (
    <div className="mt-4 flex flex-wrap items-center gap-3">
      <button
        type="button"
        onClick={() => setStage('form')}
        className="rounded-md bg-indigo-600 px-3.5 py-1.5 text-sm font-medium text-white hover:bg-indigo-500"
      >
        Try it out
      </button>
      <span className="text-sm text-slate-400 dark:text-slate-500">{caption}</span>
    </div>
  );
}
