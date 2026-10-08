'use client';

import { useEffect } from 'react';
import Link from 'next/link';

/**
 * Scoped to the (client) route group so a crash in one logged-in-user page
 * falls back within ClientLayout's own chrome (sidebar/top bar stay
 * mounted) instead of bubbling up to the root app/error.tsx, which would
 * blank the whole shell and swap in the dark public-site styling
 * (docs/CODE_REVIEW.md L-7).
 *
 * The raw error is only logged to the browser console, never rendered — see
 * app/error.tsx's own comment for why.
 */
export default function ClientAreaError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  useEffect(() => {
    console.error('Unhandled client-area render error:', error);
  }, [error]);

  return (
    <section className="mx-auto max-w-lg py-16 text-center">
      <h1 className="text-2xl font-bold text-slate-900 dark:text-slate-100">Something went wrong</h1>
      <p className="mt-2 text-sm text-slate-500 dark:text-slate-400">
        An unexpected error occurred while loading this page. You can try again, or head back to your dashboard.
      </p>
      <div className="mt-6 flex items-center justify-center gap-4 text-sm font-medium">
        <button type="button" onClick={() => reset()} className="text-indigo-600 underline hover:text-indigo-500 dark:text-indigo-400 dark:hover:text-indigo-300">
          Try again
        </button>
        <Link href="/dashboard" className="text-indigo-600 underline hover:text-indigo-500 dark:text-indigo-400 dark:hover:text-indigo-300">
          Back to dashboard
        </Link>
      </div>
    </section>
  );
}
