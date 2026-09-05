'use client';

import { useState } from 'react';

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
      const data = await res.json();
      if (!res.ok) {
        setError(data.message ?? 'Could not send a verification code.');
        return;
      }
      setStep('setup');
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
      const data = await res.json();
      if (!res.ok) {
        setError(data.message ?? 'That code is incorrect or has expired.');
        return;
      }
      setEnabled(true);
      setStep('idle');
      setCode('');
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
      const data = await res.json();
      if (!res.ok) {
        setError(data.message ?? 'Incorrect password.');
        return;
      }
      setEnabled(false);
      setStep('idle');
      setPassword('');
    } finally {
      setLoading(false);
    }
  }

  return (
    <div>
      {step === 'idle' && (
        <div className="flex items-center justify-between gap-3">
          <div>
            <p className="font-medium text-slate-700">Two-Factor Authentication (2FA)</p>
            <p className="text-xs text-slate-400">Protect your account with a code sent to your email at login</p>
          </div>
          {/* A real toggle switch, not just a visual one — clicking it starts
              the actual enable flow (emailed code) or the actual disable
              flow (password confirm) below, same as the button it replaced. */}
          <button
            type="button"
            role="switch"
            aria-checked={enabled}
            onClick={() => (enabled ? setStep('disable') : startSetup())}
            disabled={loading}
            className={`relative h-6 w-11 shrink-0 rounded-full transition-colors disabled:opacity-50 ${
              enabled ? 'bg-indigo-600' : 'bg-slate-200'
            }`}
          >
            <span
              className={`absolute top-0.5 h-5 w-5 rounded-full bg-white shadow transition-transform ${
                enabled ? 'translate-x-5' : 'translate-x-0.5'
              }`}
            />
          </button>
        </div>
      )}

      {step === 'setup' && (
        <form onSubmit={confirmEnable} className="space-y-2 text-xs">
          <p className="text-slate-500">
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
            className="w-32 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-center tracking-[0.3em] text-slate-900"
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
              className="rounded-lg border border-slate-200 px-3 py-1.5 text-slate-700 hover:bg-slate-50"
            >
              Cancel
            </button>
          </div>
        </form>
      )}

      {step === 'disable' && (
        <form onSubmit={confirmDisable} className="space-y-2 text-xs">
          <p className="text-slate-500">Enter your password to disable two-factor authentication.</p>
          <input
            type="password"
            required
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            className="w-full max-w-xs rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-slate-900"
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
              className="rounded-lg border border-slate-200 px-3 py-1.5 text-slate-700 hover:bg-slate-50"
            >
              Cancel
            </button>
          </div>
        </form>
      )}

      {error && <p className="mt-2 text-xs text-rose-600">{error}</p>}
    </div>
  );
}
