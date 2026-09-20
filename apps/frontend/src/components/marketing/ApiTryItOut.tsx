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
  confirmBeforeSend = false,
}: {
  baseUrl: string;
  action: string;
  extraParams?: ParamDef[];
  /** Params that are always sent with a constant value (e.g. status=8 for cancel) — not user-editable, so not rendered as an input. */
  fixedParams?: Record<string, string>;
  caption: string;
  /** For actions that actually spend balance or destroy state (getNumber, cancel) — an extra are-you-sure step before the real request fires, since this really does hit the live API. Read-only actions (getBalance/getStatus/getPrices) don't need it. */
  confirmBeforeSend?: boolean;
}) {
  const [stage, setStage] = useState<'idle' | 'form' | 'confirm' | 'result'>('idle');
  const [apiKey, setApiKey] = useState('');
  const [values, setValues] = useState<Record<string, string>>({});
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState<ResultState | null>(null);

  function reset() {
    setStage('idle');
    setResult(null);
  }

  function handleSendClick() {
    const missing = extraParams.find((p) => p.required && !values[p.name]?.trim());
    if (!apiKey.trim() || missing) return;
    if (confirmBeforeSend) {
      setStage('confirm');
      return;
    }
    void doSend();
  }

  async function doSend() {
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
          onClick={handleSendClick}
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

  if (stage === 'confirm') {
    return (
      <div className="mt-4 max-w-sm rounded-md border border-amber-200 bg-amber-50 p-3 dark:border-amber-500/20 dark:bg-amber-500/10">
        <p className="text-xs text-amber-700 dark:text-amber-400">
          This fires a real request against your account — {caption.charAt(0).toLowerCase() + caption.slice(1)} Continue?
        </p>
        <div className="mt-2.5 flex gap-2">
          <button
            type="button"
            onClick={() => void doSend()}
            disabled={loading}
            className="rounded-md bg-amber-600 px-2.5 py-1 text-xs font-medium text-white hover:bg-amber-500 disabled:opacity-50"
          >
            {loading ? 'Sending…' : 'Yes, send it'}
          </button>
          <button
            type="button"
            onClick={() => setStage('form')}
            disabled={loading}
            className="rounded-md px-2.5 py-1 text-xs font-medium text-amber-700 hover:bg-amber-100 dark:text-amber-400 dark:hover:bg-amber-500/10"
          >
            Back
          </button>
        </div>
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
