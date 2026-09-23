'use client';

import { useEffect, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { PENDING_2FA_KEY } from './LoginForm';

/**
 * Step two of /login → /login/verify. Reads the pendingToken login() handed
 * back with its TWO_FACTOR_REQUIRED response — never the password again,
 * that was already proven on the previous page.
 */
export function TwoFactorVerifyForm() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const [pendingToken, setPendingToken] = useState<string | null | undefined>(undefined);
  const [code, setCode] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [resendState, setResendState] = useState<'idle' | 'sending' | 'sent'>('idle');

  // Deliberately an effect, not a lazy useState initializer: this
  // component's markup is still rendered server-side on first paint, where
  // sessionStorage doesn't exist — reading it during render would either
  // crash the server render or, if guarded, mismatch the client's real
  // value and trip a hydration warning. Deferring to an effect keeps both
  // passes rendering the same "checking…" state (pendingToken === undefined)
  // and only reveals the real value once it's safe to read.
  //
  // undefined = "haven't checked yet"; null = checked, nothing there.
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- see comment above: this is a genuine browser-only read, not a derivable value
    setPendingToken(sessionStorage.getItem(PENDING_2FA_KEY));
  }, []);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!pendingToken) return;
    setError(null);
    setLoading(true);
    try {
      const res = await fetch('/api/auth/2fa/verify-login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ pendingToken, code }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(data.message ?? 'Invalid two-factor code');
        return;
      }
      sessionStorage.removeItem(PENDING_2FA_KEY);
      // Same role-aware redirect rule as LoginForm's own success path.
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

  async function handleResend() {
    if (!pendingToken) return;
    setError(null);
    setResendState('sending');
    try {
      const res = await fetch('/api/auth/2fa/resend-login-code', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ pendingToken }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(data.message ?? 'Could not send another code just yet — try again in a minute.');
        setResendState('idle');
        return;
      }
      setResendState('sent');
    } catch {
      setError('Could not reach the server. Please try again.');
      setResendState('idle');
    }
  }

  // Same markup on the server and on the client's first paint — the real
  // value only arrives once the effect above has run.
  if (pendingToken === undefined) {
    return null;
  }

  // Landed here directly (bookmark, refresh after the token's 5-minute
  // expiry, back-button from a finished session) with nothing to verify —
  // send them to start over rather than showing a dead form.
  if (pendingToken === null) {
    return (
      <div className="space-y-3">
        <p className="text-sm text-rose-600 dark:text-rose-400">Your verification session has expired. Please log in again.</p>
        <a
          href="/login"
          className="block w-full rounded-lg border border-slate-200 py-2.5 text-center text-sm font-medium text-slate-700 hover:bg-slate-50 dark:border-white/10 dark:text-slate-300 dark:hover:bg-white/5"
        >
          Back to login
        </a>
      </div>
    );
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      <div>
        <label className="mb-1 block text-sm font-medium text-slate-700 dark:text-slate-300">Two-factor code</label>
        <input
          type="text"
          inputMode="numeric"
          autoFocus
          required
          maxLength={6}
          placeholder="123456"
          value={code}
          onChange={(e) => setCode(e.target.value.replace(/\D/g, ''))}
          className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2.5 text-center tracking-[0.3em] text-slate-900 focus:outline-none focus:ring-2 focus:ring-cyan-500/30 dark:border-white/10 dark:bg-white/5 dark:text-slate-100"
        />
        <p className="mt-1 text-xs text-slate-400 dark:text-slate-500">
          Check your email — we&apos;ve sent a fresh 6-digit code there.{' '}
          <button
            type="button"
            onClick={handleResend}
            disabled={resendState !== 'idle'}
            className="font-medium text-cyan-600 hover:underline disabled:no-underline disabled:opacity-60 dark:text-cyan-400"
          >
            {resendState === 'sending' ? 'Sending…' : resendState === 'sent' ? 'Code sent' : 'Resend code'}
          </button>
        </p>
      </div>
      {error && <p className="text-sm text-rose-600 dark:text-rose-400">{error}</p>}
      <button
        type="submit"
        disabled={loading || code.length !== 6}
        className="flex w-full items-center justify-center gap-2 rounded-lg bg-gradient-to-r from-cyan-500 to-violet-600 py-2.5 font-medium text-white shadow-md shadow-cyan-500/20 transition-shadow hover:shadow-lg hover:shadow-cyan-500/30 disabled:opacity-50"
      >
        {loading ? 'Verifying…' : 'Verify & Sign In'}
      </button>
      {/* A real link, not a state toggle — always navigates back to /login
          regardless of anything else going on on this page. */}
      <a href="/login" className="block w-full text-center text-xs text-slate-400 hover:text-slate-600 dark:text-slate-500 dark:hover:text-slate-300">
        Back to password
      </a>
    </form>
  );
}
