'use client';

import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { useState } from 'react';
import { GoogleSignInButton } from './GoogleSignInButton';
import { PasswordToggleIcon } from './PasswordToggleIcon';
import { ArrowRightIcon, LockIcon, MailIcon } from './icons';

const HAS_GOOGLE_AUTH = Boolean(process.env.NEXT_PUBLIC_GOOGLE_CLIENT_ID);

export function LoginForm() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [code, setCode] = useState('');
  const [needsTwoFactor, setNeedsTwoFactor] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const res = await fetch('/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(needsTwoFactor ? { email, password, code } : { email, password }),
      });
      const data = await res.json();
      if (!res.ok) {
        if (data.message === 'TWO_FACTOR_REQUIRED') {
          setNeedsTwoFactor(true);
          return;
        }
        setError(needsTwoFactor ? 'Invalid two-factor code' : (data.message ?? 'Invalid email or password'));
        return;
      }
      // An explicit ?redirect= (set by proxy.ts when it bounced someone to
      // /login from a specific protected page) wins — but only if it's in
      // the area this role is actually allowed into; otherwise land
      // admin/staff on /admin and everyone else on /dashboard.
      const isAdminArea = data.user?.role === 'admin' || data.user?.role === 'staff';
      const fallback = isAdminArea ? '/admin' : '/dashboard';
      const redirect = searchParams.get('redirect');
      const redirectAllowed = redirect && (isAdminArea ? redirect.startsWith('/admin') : !redirect.startsWith('/admin'));
      router.push(redirectAllowed ? redirect : fallback);
    } catch {
      setError('Could not reach the server. Please try again.');
    } finally {
      setLoading(false);
    }
  }

  if (needsTwoFactor) {
    return (
      <form onSubmit={handleSubmit} className="space-y-4">
        <div>
          <label className="mb-1 block text-sm font-medium text-slate-300">Two-factor code</label>
          <input
            type="text"
            inputMode="numeric"
            autoFocus
            required
            maxLength={6}
            placeholder="123456"
            value={code}
            onChange={(e) => setCode(e.target.value.replace(/\D/g, ''))}
            className="w-full rounded-lg border border-white/10 bg-white/5 px-3 py-2.5 text-center tracking-[0.3em] text-slate-100 focus:outline-none focus:ring-2 focus:ring-cyan-500/30"
          />
          <p className="mt-1 text-xs text-slate-500">Enter the 6-digit code from your authenticator app.</p>
        </div>
        {error && <p className="text-sm text-rose-400">{error}</p>}
        <button
          type="submit"
          disabled={loading || code.length !== 6}
          className="flex w-full items-center justify-center gap-2 rounded-lg bg-gradient-to-r from-cyan-500 to-violet-600 py-2.5 font-medium text-white shadow-md shadow-cyan-500/20 transition-shadow hover:shadow-lg hover:shadow-cyan-500/30 disabled:opacity-50"
        >
          {loading ? 'Verifying…' : 'Verify & Sign In'}
        </button>
        <button
          type="button"
          onClick={() => {
            setNeedsTwoFactor(false);
            setCode('');
            setError(null);
          }}
          className="w-full text-center text-xs text-slate-500 hover:text-slate-300"
        >
          Back to password
        </button>
      </form>
    );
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
          <div className="mb-1 flex items-center justify-between">
            <label className="text-sm font-medium text-slate-300">Password</label>
            <Link href="/forgot-password" className="text-xs font-medium text-cyan-400 hover:underline">
              Forgot password?
            </Link>
          </div>
          <div className="relative">
            <LockIcon width={16} height={16} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-500" />
            <input
              type={showPassword ? 'text' : 'password'}
              required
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
        {error && <p className="text-sm text-rose-400">{error}</p>}
        <button
          type="submit"
          disabled={loading}
          className="flex w-full items-center justify-center gap-2 rounded-lg bg-gradient-to-r from-cyan-500 to-violet-600 py-2.5 font-medium text-white shadow-md shadow-cyan-500/20 transition-shadow hover:shadow-lg hover:shadow-cyan-500/30 disabled:opacity-50"
        >
          {loading ? 'Signing in…' : 'Sign In to Dashboard'}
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
        Don&apos;t have an account? <Link href="/signup" className="font-medium text-cyan-400 hover:underline">Sign up</Link>
      </p>
    </>
  );
}
