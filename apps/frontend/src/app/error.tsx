'use client';

import { useEffect } from 'react';
import Link from 'next/link';

/**
 * App Router's error boundary — every page/layout under src/app used to
 * fall back to Next.js's own default (an unbranded, dead-end error page
 * in production, a full stack-trace overlay in dev) since no error.tsx
 * existed anywhere in the tree. Matches not-found.tsx's styling so an
 * unexpected crash doesn't look jarringly different from a normal 404.
 *
 * The raw error is only logged to the browser console, never rendered —
 * a render-time exception can carry details (a query, a partial payload)
 * that shouldn't be shown to whoever's looking at the screen.
 */
export default function Error({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  useEffect(() => {
    console.error('Unhandled render error:', error);
  }, [error]);

  return (
    <section className="px-6 py-24 max-w-lg mx-auto text-center text-slate-100">
      <h1 className="text-3xl font-bold">Something went wrong</h1>
      <p className="mt-2 text-slate-400">
        An unexpected error occurred while loading this page. You can try again, or head back home.
      </p>
      <div className="mt-6 flex items-center justify-center gap-4">
        <button type="button" onClick={() => reset()} className="underline text-cyan-400">
          Try again
        </button>
        <Link href="/" className="underline text-cyan-400">
          Back to home
        </Link>
      </div>
    </section>
  );
}
