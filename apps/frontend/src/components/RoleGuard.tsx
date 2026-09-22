'use client';

import { useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import toast from 'react-hot-toast';

type Area = 'admin' | 'client';

/**
 * src/proxy.ts already redirects server-side before any of this ever
 * renders on a fresh page load, so children render immediately — this
 * component doesn't gate the initial render (that would delay/hide the
 * already-server-validated page behind a spinner on every navigation).
 * It's a client-side safety net for what proxy.ts can't catch on its own
 * (a role that changes mid-session) and the only place that can show a
 * toast: only on the rare mismatch does it swap to a loading state while
 * the redirect happens.
 */
export function RoleGuard({ area, children }: { area: Area; children: React.ReactNode }) {
  const router = useRouter();
  const [redirecting, setRedirecting] = useState(false);

  useEffect(() => {
    let cancelled = false;

    fetch('/api/me', { cache: 'no-store' })
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (cancelled) return;
        const actualArea: Area = data?.role === 'admin' || data?.role === 'staff' ? 'admin' : 'client';
        if (actualArea !== area) {
          setRedirecting(true);
          // react-hot-toast has no toast.info() — a plain toast with an
          // explicit icon is its closest equivalent.
          toast(`Redirecting you to your ${actualArea} dashboard…`, { icon: 'ℹ️' });
          router.replace(actualArea === 'admin' ? '/admin' : '/dashboard');
        }
      })
      .catch(() => {
        // /api/me failing is not this component's problem to solve —
        // proxy.ts is the real authorization boundary, this is only UX.
      });

    return () => {
      cancelled = true;
    };
  }, [area, router]);

  if (redirecting) {
    return (
      <div className="flex h-screen w-full items-center justify-center bg-slate-50">
        <div className="h-8 w-8 animate-spin rounded-full border-2 border-slate-200 border-t-indigo-600" />
      </div>
    );
  }

  return <>{children}</>;
}
