import { Suspense } from 'react';
import { VerifyEmailStatus } from '@/components/VerifyEmailStatus';

export default function VerifyEmailPage() {
  return (
    <section className="px-6 py-16 max-w-sm mx-auto">
      <h1 className="text-2xl font-semibold text-white">Verify your email</h1>
      <div className="mt-6">
        <Suspense fallback={null}>
          <VerifyEmailStatus />
        </Suspense>
      </div>
    </section>
  );
}
