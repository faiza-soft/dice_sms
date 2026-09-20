'use client';

import { useState } from 'react';
import { CopyIcon, CheckIcon } from '../icons';

const TONE_LABEL: Record<string, string> = {
  success: 'text-emerald-600 dark:text-emerald-400',
  error: 'text-rose-600 dark:text-rose-400',
  neutral: 'text-slate-500 dark:text-slate-400',
};

/** Dark, labeled code panel with a copy button — used for every request/response example on the API docs page. */
export function ApiCodeBlock({
  label,
  lines,
  tone = 'neutral',
}: {
  label: string;
  lines: string[];
  tone?: 'success' | 'error' | 'neutral';
}) {
  const [copied, setCopied] = useState(false);
  const text = lines.join('\n');

  function handleCopy() {
    navigator.clipboard?.writeText(text).catch(() => undefined);
    setCopied(true);
    setTimeout(() => setCopied(false), 1500);
  }

  return (
    <div className="overflow-hidden rounded-xl border border-slate-200 bg-slate-50 shadow-sm dark:border-slate-800 dark:bg-slate-950 dark:shadow-lg">
      <div className="flex items-center justify-between border-b border-slate-200 px-4 py-2 dark:border-slate-800">
        <span className={`text-[11px] font-semibold uppercase tracking-wide ${TONE_LABEL[tone]}`}>{label}</span>
        <button
          type="button"
          onClick={handleCopy}
          className="flex items-center gap-1.5 text-[11px] font-medium text-slate-500 hover:text-slate-700 dark:text-slate-400 dark:hover:text-slate-200"
        >
          {copied ? (
            <>
              <CheckIcon width={12} height={12} className="text-emerald-600 dark:text-emerald-400" /> Copied
            </>
          ) : (
            <>
              <CopyIcon width={12} height={12} /> Copy
            </>
          )}
        </button>
      </div>
      <pre className="overflow-x-auto p-4 text-xs leading-relaxed text-slate-700 dark:text-slate-300">
        <code>
          {lines.map((line, i) => (
            <div key={i} className={line.trim().startsWith('#') ? 'text-slate-500 dark:text-slate-500' : ''}>
              {line || ' '}
            </div>
          ))}
        </code>
      </pre>
    </div>
  );
}
