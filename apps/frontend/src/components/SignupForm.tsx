'use client';

import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { useEffect, useState } from 'react';
import { GoogleSignInButton } from './GoogleSignInButton';
import { toErrorMessage } from '@/lib/errorMessage';
import { PasswordToggleIcon } from './PasswordToggleIcon';
import { ArrowRightIcon, CheckIcon, LockIcon, MailIcon, UsersIcon } from './icons';

const HAS_GOOGLE_AUTH = Boolean(process.env.NEXT_PUBLIC_GOOGLE_CLIENT_ID);

export function SignupForm() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [agreed, setAgreed] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  // Prefilled from a referral link (?ref=CODE) but still editable, and
  // typable from scratch — codes get passed on verbally and over chat as
  // often as they get clicked, and until now there was nowhere to enter one.
  const [referralCode, setReferralCode] = useState(searchParams.get('ref') ?? '');
  // Holds the code each answer was actually about, so a result can never be
  // shown against a code the user has since edited.
  const [checked, setChecked] = useState<{ code: string; valid: boolean } | null>(null);

  const trimmedCode = referralCode.trim();
  const codeStatus: 'idle' | 'checking' | 'valid' | 'invalid' = !trimmedCode
    ? 'idle'
    : checked?.code === trimmedCode
      ? checked.valid
        ? 'valid'
        : 'invalid'
      : 'checking';

  // Checked as it's typed rather than on submit: the backend deliberately
  // ignores an unknown code instead of failing the signup, so without this
  // a typo would cost someone their referral with nothing on screen to say so.
  useEffect(() => {
    const code = referralCode.trim();
    if (!code) return;
    let cancelled = false;
    const timer = setTimeout(() => {
      fetch(`/api/auth/referral-code/validate?code=${encodeURIComponent(code)}`)
        .then((res) => res.json())
        .then((data: { valid?: boolean }) => {
          if (!cancelled) setChecked({ code, valid: !!data.valid });
        })
        .catch(() => {
          // A network blip shouldn't accuse a good code of being wrong — the
          // field falls back to its "still checking" state instead.
          if (!cancelled) setChecked(null);
        });
    }, 400);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [referralCode]);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    // Replaces native HTML5 required/type=email/minLength validation (form
    // has noValidate below) — the browser's own validation bubble renders
    // as a plain light popup even in dark mode, jarring against the rest
    // of this form's carefully themed dark styling. Same styled
    // inline-error slot the "agree to Terms" check right below already used.
    if (!email.trim()) {
      setError('Please enter your email address.');
      return;
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
      setError('Please enter a valid email address.');
      return;
    }
    if (password.length < 6) {
      setError('Password must be at least 6 characters.');
      return;
    }
    if (!agreed) {
      setError('Please agree to the Terms and Privacy Policy to continue.');
      return;
    }
    setLoading(true);
    try {
      const res = await fetch('/api/auth/signup', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email,
          password,
          // Omitted rather than sent empty — the DTO's field is optional.
          ...(referralCode.trim() ? { referralCode: referralCode.trim() } : {}),
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(toErrorMessage(data.message, 'Could not create your account'));
        return;
      }
      // Not straight to the dashboard: proxy.ts won't let an unverified
      // account in there, and this is where the emailed code gets entered.
      router.push('/verify-email');
    } catch {
      setError('Could not reach the server. Please try again.');
    } finally {
      setLoading(false);
    }
  }

  return (
    <>
      <form onSubmit={handleSubmit} noValidate className="space-y-4">
        <div>
          <label htmlFor="signup-email" className="mb-1 block text-sm font-medium text-slate-700 dark:text-slate-300">Email Address</label>
          <div className="relative">
            <MailIcon width={16} height={16} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 dark:text-slate-500" />
            <input
              id="signup-email"
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="w-full rounded-lg border border-slate-200 bg-white py-2.5 pl-10 pr-3 text-slate-900 focus:outline-none focus:ring-2 focus:ring-cyan-500/30 dark:border-white/10 dark:bg-white/5 dark:text-slate-100"
            />
          </div>
        </div>
        <div>
          <label htmlFor="signup-password" className="mb-1 block text-sm font-medium text-slate-700 dark:text-slate-300">Password</label>
          <div className="relative">
            <LockIcon width={16} height={16} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 dark:text-slate-500" />
            <input
              id="signup-password"
              type={showPassword ? 'text' : 'password'}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="w-full rounded-lg border border-slate-200 bg-white py-2.5 pl-10 pr-10 text-slate-900 focus:outline-none focus:ring-2 focus:ring-cyan-500/30 dark:border-white/10 dark:bg-white/5 dark:text-slate-100"
            />
            <button
              type="button"
              onClick={() => setShowPassword((v) => !v)}
              className="absolute inset-y-0 right-0 flex items-center px-3 text-slate-400 hover:text-slate-600 dark:text-slate-500 dark:hover:text-slate-300"
              aria-label={showPassword ? 'Hide password' : 'Show password'}
            >
              <PasswordToggleIcon visible={showPassword} />
            </button>
          </div>
        </div>
        <div>
          <label className="mb-1 block text-sm font-medium text-slate-700 dark:text-slate-300">
            Referral Code <span className="font-normal text-slate-400 dark:text-slate-500">(optional)</span>
          </label>
          <div className="relative">
            <UsersIcon width={16} height={16} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 dark:text-slate-500" />
            <input
              type="text"
              value={referralCode}
              // Uppercased as it's typed to match how codes are stored and
              // shown everywhere else — the backend accepts either case, but
              // the field shouldn't look different from the code on the
              // referrer's screen.
              onChange={(e) => setReferralCode(e.target.value.toUpperCase())}
              placeholder="e.g. A3F92B7C"
              maxLength={16}
              className="w-full rounded-lg border border-slate-200 bg-white py-2.5 pl-10 pr-10 font-mono uppercase tracking-wider text-slate-900 placeholder:font-sans placeholder:normal-case placeholder:tracking-normal placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-cyan-500/30 dark:border-white/10 dark:bg-white/5 dark:text-slate-100 dark:placeholder:text-slate-500"
            />
            {codeStatus === 'valid' && (
              <CheckIcon width={16} height={16} className="absolute right-3 top-1/2 -translate-y-1/2 text-emerald-500 dark:text-emerald-400" />
            )}
          </div>
          {codeStatus === 'checking' && <p className="mt-1 text-xs text-slate-400 dark:text-slate-500">Checking code…</p>}
          {codeStatus === 'valid' && <p className="mt-1 text-xs text-emerald-600 dark:text-emerald-400">Referral code applied.</p>}
          {codeStatus === 'invalid' && (
            <p className="mt-1 text-xs text-amber-600 dark:text-amber-400">
              We don&apos;t recognise that code — you can still sign up without it.
            </p>
          )}
        </div>
        <label className="flex items-start gap-2 text-sm text-slate-600 dark:text-slate-400">
          <input
            type="checkbox"
            checked={agreed}
            onChange={(e) => setAgreed(e.target.checked)}
            className="mt-1"
          />
          I&apos;m 13+ and agree to the Terms &amp; Privacy Policy
        </label>
        {error && <p className="text-sm text-rose-600 dark:text-rose-400">{error}</p>}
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
          <div className="my-5 flex items-center gap-3 text-xs font-medium uppercase tracking-wide text-slate-400 dark:text-slate-500">
            <div className="h-px flex-1 bg-slate-200 dark:bg-white/10" />
            Or continue with
            <div className="h-px flex-1 bg-slate-200 dark:bg-white/10" />
          </div>
          <GoogleSignInButton referralCode={referralCode.trim() || undefined} />
        </>
      )}

      <p className="mt-6 text-center text-sm text-slate-500 dark:text-slate-400">
        Already have an account? <Link href="/login" className="font-medium text-cyan-600 hover:underline dark:text-cyan-400">Log in</Link>
      </p>
    </>
  );
}
