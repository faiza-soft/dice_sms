import { Suspense } from 'react';
import { VerifyEmailPanel } from '@/components/VerifyEmailPanel';

export const metadata = {
  title: 'Verify your email — DiceSMS',
};

/**
 * Where signup sends people instead of straight to the dashboard, and where
 * proxy.ts sends any unverified account that tries to go there anyway.
 */
export default function VerifyEmailPage() {
  return (
    <section className="min-h-screen bg-white px-6 py-16 dark:bg-slate-950">
      <div className="mx-auto max-w-md">
        <h1 className="text-2xl font-semibold text-slate-900 dark:text-white">Verify your email</h1>
        <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
          One last step before your dashboard is ready.
        </p>
        <div className="mt-6">
          <Suspense fallback={null}>
            <VerifyEmailPanel />
          </Suspense>
        </div>
      </div>
    </section>
  );
}
