'use client';

import { useState } from 'react';
import { CopyIcon, CheckIcon } from '../icons';

/** Dark, labeled code panel with a copy button — used for every request/response example on the API docs page. */
export function ApiCodeBlock({ label, lines }: { label: string; lines: string[] }) {
  const [copied, setCopied] = useState(false);
  const text = lines.join('\n');

  function handleCopy() {
    navigator.clipboard?.writeText(text).catch(() => undefined);
    setCopied(true);
    setTimeout(() => setCopied(false), 1500);
  }

  return (
    <div className="overflow-hidden rounded-xl border border-slate-800 bg-slate-950 shadow-lg">
      <div className="flex items-center justify-between border-b border-slate-800 px-4 py-2">
        <span className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">{label}</span>
        <button
          type="button"
          onClick={handleCopy}
          className="flex items-center gap-1.5 text-[11px] font-medium text-slate-400 hover:text-slate-200"
        >
          {copied ? (
            <>
              <CheckIcon width={12} height={12} className="text-emerald-400" /> Copied
            </>
          ) : (
            <>
              <CopyIcon width={12} height={12} /> Copy
            </>
          )}
        </button>
      </div>
      <pre className="overflow-x-auto p-4 text-xs leading-relaxed text-slate-300">
        <code>
          {lines.map((line, i) => (
            <div key={i} className={line.trim().startsWith('#') ? 'text-slate-500' : ''}>
              {line || ' '}
            </div>
          ))}
        </code>
      </pre>
    </div>
  );
}
