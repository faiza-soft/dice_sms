'use client';

import { useState } from 'react';

export function TwoFactorPanel({ initialEnabled }: { initialEnabled: boolean }) {
  const [enabled, setEnabled] = useState(initialEnabled);
  const [step, setStep] = useState<'idle' | 'setup' | 'disable'>('idle');
  const [secret, setSecret] = useState<string | null>(null);
  const [otpauthUrl, setOtpauthUrl] = useState<string | null>(null);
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
        setError(data.message ?? 'Could not start 2FA setup.');
        return;
      }
      setSecret(data.secret);
      setOtpauthUrl(data.otpauthUrl);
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
        setError(data.message ?? 'Invalid code — try again.');
        return;
      }
      setEnabled(true);
      setStep('idle');
      setCode('');
      setSecret(null);
      setOtpauthUrl(null);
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
      <dt className="text-slate-500">Two-factor authentication</dt>
      <dd className="mt-1">
        {step === 'idle' && (
          <div className="flex items-center gap-3">
            <span
              className={`rounded-full px-2 py-0.5 text-xs font-medium ${
                enabled ? 'bg-emerald-50 text-emerald-600' : 'bg-slate-100 text-slate-500'
              }`}
            >
              {enabled ? 'Enabled' : 'Disabled'}
            </span>
            <button
              onClick={() => (enabled ? setStep('disable') : startSetup())}
              disabled={loading}
              className="rounded-lg border border-slate-200 px-3 py-1.5 text-xs text-slate-700 hover:bg-slate-50 disabled:opacity-50"
            >
              {loading ? 'Loading…' : enabled ? 'Disable' : 'Enable'}
            </button>
          </div>
        )}

        {step === 'setup' && secret && (
          <form onSubmit={confirmEnable} className="space-y-2 text-xs">
            <p className="text-slate-500">
              Add this key to your authenticator app (Google Authenticator, Authy, 1Password, ...), then enter the
              6-digit code it shows.
            </p>
            <p className="break-all rounded-lg border border-slate-200 bg-slate-50 p-2 font-mono text-slate-900">{secret}</p>
            {otpauthUrl && <p className="break-all text-slate-400">{otpauthUrl}</p>}
            <input
              type="text"
              inputMode="numeric"
              maxLength={6}
              placeholder="123456"
              required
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
      </dd>
    </div>
  );
}
