'use client';

import { useState } from 'react';
import { ToggleSwitch } from './ToggleSwitch';
import { toErrorMessage } from '@/lib/errorMessage';

export function TwoFactorPanel({ initialEnabled }: { initialEnabled: boolean }) {
  const [enabled, setEnabled] = useState(initialEnabled);
  const [step, setStep] = useState<'idle' | 'setup' | 'disable'>('idle');
  const [code, setCode] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  async function startSetup() {
    setError(null);
    setLoading(true);
    try {
      const res = await fetch('/api/auth/2fa/setup', { method: 'POST' });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(toErrorMessage(data.message, 'Could not send a verification code.'));
        return;
      }
      setStep('setup');
    } catch {
      setError('Could not reach the server. Please try again.');
    } finally {
      setLoading(false);
    }
  }

  async function confirmEnable(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const res = await fetch('/api/auth/2fa/enable', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ code }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(toErrorMessage(data.message, 'That code is incorrect or has expired.'));
        return;
      }
      setEnabled(true);
      setStep('idle');
      setCode('');
    } catch {
      setError('Could not reach the server. Please try again.');
    } finally {
      setLoading(false);
    }
  }

  async function confirmDisable(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const res = await fetch('/api/auth/2fa/disable', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ password }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(toErrorMessage(data.message, 'Incorrect password.'));
        return;
      }
      setEnabled(false);
      setStep('idle');
      setPassword('');
    } catch {
      setError('Could not reach the server. Please try again.');
    } finally {
      setLoading(false);
    }
  }

  return (
    <div>
      {step === 'idle' && (
        <div className="flex items-center justify-between gap-3">
          <div>
            <p className="font-medium text-slate-700 dark:text-slate-300">Two-Factor Authentication (2FA)</p>
            <p className="text-xs text-slate-400 dark:text-slate-500">Protect your account with a code sent to your email at login</p>
          </div>
          {/* Same shared switch every other toggle in the app uses (Wallet &
              Transfers, Webhook) — clicking it starts the actual enable flow
              (emailed code) or the actual disable flow (password confirm)
              below, same as the button it replaced. */}
          <ToggleSwitch
            checked={enabled}
            onChange={() => (enabled ? setStep('disable') : startSetup())}
            disabled={loading}
            label={enabled ? 'Disable two-factor authentication' : 'Enable two-factor authentication'}
          />
        </div>
      )}

      {step === 'setup' && (
        <form onSubmit={confirmEnable} className="space-y-2 text-xs">
          <p className="text-slate-500 dark:text-slate-400">
            We&apos;ve emailed a 6-digit code to your address. Enter it below to turn on two-factor authentication —
            from now on, logging in will ask for a fresh code sent the same way.
          </p>
          <input
            type="text"
            inputMode="numeric"
            maxLength={6}
            placeholder="123456"
            required
            autoFocus
            value={code}
            onChange={(e) => setCode(e.target.value.replace(/\D/g, ''))}
            className="w-32 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-center tracking-[0.3em] text-slate-900 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
          />
          <div className="flex gap-2">
            <button
              type="submit"
              disabled={loading || code.length !== 6}
              className="rounded-lg bg-indigo-600 px-3 py-1.5 font-medium text-white hover:bg-indigo-500 disabled:opacity-50"
            >
              {loading ? 'Confirming…' : 'Confirm & Enable'}
            </button>
            <button
              type="button"
              onClick={() => {
                setStep('idle');
                setCode('');
                setError(null);
              }}
              className="rounded-lg border border-slate-200 px-3 py-1.5 text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
            >
              Cancel
            </button>
          </div>
        </form>
      )}

      {step === 'disable' && (
        <form onSubmit={confirmDisable} className="space-y-2 text-xs">
          <p className="text-slate-500 dark:text-slate-400">Enter your password to disable two-factor authentication.</p>
          <input
            type="password"
            required
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            className="w-full max-w-xs rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-slate-900 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
          />
          <div className="flex gap-2">
            <button
              type="submit"
              disabled={loading}
              className="rounded-lg bg-rose-600 px-3 py-1.5 font-medium text-white hover:bg-rose-500 disabled:opacity-50"
            >
              {loading ? 'Disabling…' : 'Disable 2FA'}
            </button>
            <button
              type="button"
              onClick={() => {
                setStep('idle');
                setPassword('');
                setError(null);
              }}
              className="rounded-lg border border-slate-200 px-3 py-1.5 text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
            >
              Cancel
            </button>
          </div>
        </form>
      )}

      {error && <p className="mt-2 text-xs text-rose-600 dark:text-rose-400">{error}</p>}
    </div>
  );
}
