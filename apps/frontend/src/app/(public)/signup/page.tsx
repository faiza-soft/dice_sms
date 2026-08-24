import Link from 'next/link';
import { SignupForm } from '@/components/SignupForm';

export default function SignupPage() {
  return (
    <section className="px-6 py-16 max-w-sm mx-auto">
      <h1 className="text-2xl font-semibold mb-6">Create an account</h1>
      <SignupForm />
      <p className="mt-4 text-sm text-white/60">
        Already have an account? <Link href="/login" className="underline">Log in</Link>
      </p>
    </section>
  );
}
