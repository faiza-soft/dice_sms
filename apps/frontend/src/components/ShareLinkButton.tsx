'use client';

import { useState } from 'react';
import { CopyIcon } from './icons';

/** Real share action: copies this page's own URL. No fabricated share-sheet integration. */
export function ShareLinkButton() {
  const [copied, setCopied] = useState(false);

  function handleClick() {
    navigator.clipboard?.writeText(window.location.href).then(() => {
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    });
  }

  return (
    <button
      onClick={handleClick}
      className="flex items-center gap-1.5 rounded-lg border border-slate-200 px-3.5 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
    >
      <CopyIcon width={14} height={14} /> {copied ? 'Link Copied' : 'Copy Link'}
    </button>
  );
}
