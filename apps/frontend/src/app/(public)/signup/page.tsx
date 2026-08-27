import { Suspense } from 'react';
import Link from 'next/link';
import { SignupForm } from '@/components/SignupForm';

export default function SignupPage() {
  return (
    <section className="px-6 py-16 max-w-sm mx-auto">
      <h1 className="text-2xl font-semibold mb-6 text-white">Create an account</h1>
      <Suspense fallback={null}>
        <SignupForm />
      </Suspense>
      <p className="mt-4 text-sm text-slate-400">
        Already have an account? <Link href="/login" className="underline text-cyan-400">Log in</Link>
      </p>
    </section>
  );
}
