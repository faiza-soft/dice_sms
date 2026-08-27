import { Suspense } from 'react';
import Link from 'next/link';
import { LoginForm } from '@/components/LoginForm';

export default function LoginPage() {
  return (
    <section className="px-6 py-16 max-w-sm mx-auto">
      <h1 className="text-2xl font-semibold mb-6 text-white">Log in</h1>
      <Suspense fallback={null}>
        <LoginForm />
      </Suspense>
      <p className="mt-4 text-sm text-slate-400">
        Don&apos;t have an account? <Link href="/signup" className="underline text-cyan-400">Sign up</Link>
      </p>
      <p className="mt-2 text-sm text-slate-400">
        <Link href="/forgot-password" className="underline text-cyan-400">Forgot password?</Link>
      </p>
    </section>
  );
}
