'use client';

import { useRouter, useSearchParams } from 'next/navigation';
import { useCallback, useEffect, useState } from 'react';
import { CheckIcon, MailIcon } from './icons';

type Phase = 'verifying-link' | 'awaiting-code' | 'verified';

/**
 * The stop signup now lands on: an account exists and is signed in, but
 * can't reach the dashboard until its email is confirmed (proxy.ts enforces
 * that). Both routes out of here come from the same email — click its link,
 * or type its 6-digit code — because whichever device opens the email isn't
 * necessarily the one that signed up.
 */
export function VerifyEmailPanel() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const token = searchParams.get('token');

  const [phase, setPhase] = useState<Phase>(token ? 'verifying-link' : 'awaiting-code');
  const [code, setCode] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [resendState, setResendState] = useState<'idle' | 'sending' | 'sent'>('idle');
  const [email, setEmail] = useState<string | null>(null);

  /**
   * The session cookie still carries emailVerified: false at this point, so
   * without swapping it for a freshly-signed one proxy.ts would bounce the
   * user straight back here. Falls back to the login page when there's no
   * session to refresh — that's the case where the link was opened in a
   * different browser to the one that signed up.
   */
  const finish = useCallback(async () => {
    setPhase('verified');
    let signedIn = false;
    try {
      signedIn = (await fetch('/api/auth/refresh', { method: 'POST' })).ok;
    } catch {
      signedIn = false;
    }
    router.push(signedIn ? '/dashboard' : '/login');
  }, [router]);

  // Ground truth from the database, not the session cookie's claim — a
  // token issued (or last refreshed) before this account got verified some
  // other way still says emailVerified: false (or omits the claim
  // entirely), which is exactly what left already-verified accounts stuck
  // looking at this form instead of proxy.ts ever redirecting them away
  // from it. This also doubles as "whose inbox to check" for the message
  // below.
  useEffect(() => {
    if (token) return; // the link path below handles its own outcome
    fetch('/api/me')
      .then((res) => (res.ok ? res.json() : null))
      .then((data: { email?: string; emailVerified?: boolean } | null) => {
        setEmail(data?.email ?? null);
        if (data?.emailVerified) {
          finish();
        }
      })
      .catch(() => setEmail(null));
  }, [token, finish]);

  useEffect(() => {
    if (!token) return;
    fetch('/api/auth/verify-email', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ token }),
    })
      .then(async (res) => {
        if (!res.ok) {
          const data = await res.json().catch(() => ({}));
          // Not a dead end: the code from the same email may still work, so
          // drop through to the form rather than leaving them stranded.
          setError(data.message ?? 'That link is invalid or has expired.');
          setPhase('awaiting-code');
          return;
        }
        await finish();
      })
      .catch(() => {
        setError('Could not reach the server. Enter your code instead, or try the link again.');
        setPhase('awaiting-code');
      });
  }, [token, finish]);

  async function handleSubmitCode(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      const res = await fetch('/api/auth/verify-email/code', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ code }),
      });
      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        setError(data.message ?? 'That code is incorrect or has expired.');
        return;
      }
      await finish();
    } catch {
      setError('Could not reach the server. Please try again.');
    } finally {
      setSubmitting(false);
    }
  }

  async function handleResend() {
    setError(null);
    setResendState('sending');
    try {
      const res = await fetch('/api/auth/verify-email/resend', { method: 'POST' });
      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        setError(data.message ?? 'Could not send another email just yet — try again in a minute.');
        setResendState('idle');
        return;
      }
      setResendState('sent');
    } catch {
      setError('Could not reach the server. Please try again.');
      setResendState('idle');
    }
  }

  if (phase === 'verifying-link') {
    return <p className="text-sm text-slate-500 dark:text-slate-400">Verifying your email…</p>;
  }

  if (phase === 'verified') {
    return (
      <p className="flex items-center gap-2 text-sm text-emerald-600 dark:text-emerald-400">
        <CheckIcon width={16} height={16} /> Email verified — taking you to your dashboard…
      </p>
    );
  }

  return (
    <div className="space-y-5">
      <div className="flex items-start gap-3 rounded-xl border border-slate-200 bg-slate-50 p-4 dark:border-white/10 dark:bg-white/5">
        <MailIcon width={18} height={18} className="mt-0.5 shrink-0 text-cyan-600 dark:text-cyan-400" />
        <p className="text-sm text-slate-600 dark:text-slate-300">
          We sent a 6-digit code to {email ? <span className="font-medium text-slate-900 dark:text-white">{email}</span> : 'your email'}.
          Enter it below, or click the link in the same email — either one finishes the job.
        </p>
      </div>

      <form onSubmit={handleSubmitCode} className="space-y-3">
        <label htmlFor="verification-code" className="block text-sm font-medium text-slate-700 dark:text-slate-300">
          Verification code
        </label>
        <input
          id="verification-code"
          inputMode="numeric"
          autoComplete="one-time-code"
          maxLength={6}
          required
          value={code}
          onChange={(e) => setCode(e.target.value.replace(/\D/g, ''))}
          placeholder="123456"
          className="w-full rounded-lg border border-slate-200 bg-white py-3 text-center font-mono text-2xl tracking-[0.5em] text-slate-900 placeholder:tracking-[0.3em] placeholder:text-slate-300 focus:outline-none focus:ring-2 focus:ring-cyan-500/30 dark:border-white/10 dark:bg-white/5 dark:text-slate-100 dark:placeholder:text-slate-600"
        />
        {error && <p className="text-sm text-rose-600 dark:text-rose-400">{error}</p>}
        <button
          type="submit"
          disabled={submitting || code.length !== 6}
          className="w-full rounded-lg bg-gradient-to-r from-cyan-500 to-violet-600 py-2.5 font-medium text-white shadow-md shadow-cyan-500/20 disabled:opacity-50"
        >
          {submitting ? 'Verifying…' : 'Verify email'}
        </button>
      </form>

      <p className="text-center text-sm text-slate-500 dark:text-slate-400">
        Didn&apos;t get it?{' '}
        <button
          type="button"
          onClick={handleResend}
          disabled={resendState !== 'idle'}
          className="font-medium text-cyan-600 hover:underline disabled:no-underline disabled:opacity-60 dark:text-cyan-400"
        >
          {resendState === 'sending' ? 'Sending…' : resendState === 'sent' ? 'Email sent' : 'Send it again'}
        </button>
      </p>
    </div>
  );
}
