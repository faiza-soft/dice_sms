import { Suspense } from 'react';
import { ResetPasswordForm } from '@/components/ResetPasswordForm';

export default function ResetPasswordPage() {
  return (
    <section className="min-h-screen bg-white px-6 py-16 dark:bg-slate-950">
      <div className="mx-auto max-w-sm">
        <h1 className="text-2xl font-semibold text-slate-900 dark:text-white">Set a new password</h1>
        <div className="mt-6">
          <Suspense fallback={null}>
            <ResetPasswordForm />
          </Suspense>
        </div>
      </div>
    </section>
  );
}
