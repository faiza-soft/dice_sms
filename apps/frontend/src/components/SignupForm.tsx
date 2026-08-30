'use client';

import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { useState } from 'react';
import { GoogleSignInButton } from './GoogleSignInButton';
import { PasswordToggleIcon } from './PasswordToggleIcon';
import { ArrowRightIcon, LockIcon, MailIcon } from './icons';

const HAS_GOOGLE_AUTH = Boolean(process.env.NEXT_PUBLIC_GOOGLE_CLIENT_ID);

export function SignupForm() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const referralCode = searchParams.get('ref') ?? undefined;
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [agreed, setAgreed] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    if (!agreed) {
      setError('Please agree to the Terms and Privacy Policy to continue.');
      return;
    }
    setLoading(true);
    try {
      const res = await fetch('/api/auth/signup', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, password, referralCode }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.message ?? 'Could not create your account');
        return;
      }
      router.push('/dashboard');
    } catch {
      setError('Could not reach the server. Please try again.');
    } finally {
      setLoading(false);
    }
  }

  return (
    <>
      <form onSubmit={handleSubmit} className="space-y-4">
        <div>
          <label className="mb-1 block text-sm font-medium text-slate-300">Email Address</label>
          <div className="relative">
            <MailIcon width={16} height={16} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-500" />
            <input
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="w-full rounded-lg border border-white/10 bg-white/5 py-2.5 pl-10 pr-3 text-slate-100 focus:outline-none focus:ring-2 focus:ring-cyan-500/30"
            />
          </div>
        </div>
        <div>
          <label className="mb-1 block text-sm font-medium text-slate-300">Password</label>
          <div className="relative">
            <LockIcon width={16} height={16} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-500" />
            <input
              type={showPassword ? 'text' : 'password'}
              required
              minLength={6}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="w-full rounded-lg border border-white/10 bg-white/5 py-2.5 pl-10 pr-10 text-slate-100 focus:outline-none focus:ring-2 focus:ring-cyan-500/30"
            />
            <button
              type="button"
              onClick={() => setShowPassword((v) => !v)}
              className="absolute inset-y-0 right-0 flex items-center px-3 text-slate-500 hover:text-slate-300"
              tabIndex={-1}
              aria-label={showPassword ? 'Hide password' : 'Show password'}
            >
              <PasswordToggleIcon visible={showPassword} />
            </button>
          </div>
        </div>
        <label className="flex items-start gap-2 text-sm text-slate-400">
          <input
            type="checkbox"
            checked={agreed}
            onChange={(e) => setAgreed(e.target.checked)}
            className="mt-1"
          />
          I&apos;m 13+ and agree to the Terms &amp; Privacy Policy
        </label>
        {error && <p className="text-sm text-rose-400">{error}</p>}
        <button
          type="submit"
          disabled={loading}
          className="flex w-full items-center justify-center gap-2 rounded-lg bg-gradient-to-r from-cyan-500 to-violet-600 py-2.5 font-medium text-white shadow-md shadow-cyan-500/20 transition-shadow hover:shadow-lg hover:shadow-cyan-500/30 disabled:opacity-50"
        >
          {loading ? 'Creating account…' : 'Create Account'}
          {!loading && <ArrowRightIcon width={16} height={16} />}
        </button>
      </form>

      {HAS_GOOGLE_AUTH && (
        <>
          <div className="my-5 flex items-center gap-3 text-xs font-medium uppercase tracking-wide text-slate-500">
            <div className="h-px flex-1 bg-white/10" />
            Or continue with
            <div className="h-px flex-1 bg-white/10" />
          </div>
          <GoogleSignInButton />
        </>
      )}

      <p className="mt-6 text-center text-sm text-slate-400">
        Already have an account? <Link href="/login" className="font-medium text-cyan-400 hover:underline">Log in</Link>
      </p>
    </>
  );
}
