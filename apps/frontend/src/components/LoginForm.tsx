'use client';

import { useRouter, useSearchParams } from 'next/navigation';
import { useState } from 'react';
import { PasswordToggleIcon } from './PasswordToggleIcon';

export function LoginForm() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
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
        body: JSON.stringify({ email, password }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.message ?? 'Invalid email or password');
        return;
      }
      // An explicit ?redirect= (set by proxy.ts when it bounced someone to
      // /login from a specific protected page) wins — but only if it's in
      // the area this role is actually allowed into; otherwise land admins
      // on /admin and everyone else on /dashboard.
      const isAdmin = data.user?.role === 'admin';
      const fallback = isAdmin ? '/admin' : '/dashboard';
      const redirect = searchParams.get('redirect');
      const redirectAllowed = redirect && (isAdmin ? redirect.startsWith('/admin') : !redirect.startsWith('/admin'));
      router.push(redirectAllowed ? redirect : fallback);
    } catch {
      setError('Could not reach the server. Please try again.');
    } finally {
      setLoading(false);
    }
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      <div>
        <label className="block text-sm mb-1 text-slate-400">Email</label>
        <input
          type="email"
          required
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          className="w-full rounded-lg border border-white/10 bg-white/5 px-3 py-2 text-slate-100 focus:outline-none focus:ring-2 focus:ring-cyan-500/30"
        />
      </div>
      <div>
        <label className="block text-sm mb-1 text-slate-400">Password</label>
        <div className="relative">
          <input
            type={showPassword ? 'text' : 'password'}
            required
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            className="w-full rounded-lg border border-white/10 bg-white/5 px-3 py-2 pr-10 text-slate-100 focus:outline-none focus:ring-2 focus:ring-cyan-500/30"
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
      {error && <p className="text-rose-400 text-sm">{error}</p>}
      <button
        type="submit"
        disabled={loading}
        className="w-full rounded-lg bg-gradient-to-r from-cyan-500 to-violet-600 text-white py-2 font-medium shadow-md shadow-cyan-500/20 transition-shadow hover:shadow-lg hover:shadow-cyan-500/30 disabled:opacity-50"
      >
        {loading ? 'Logging in…' : 'Log in'}
      </button>
    </form>
  );
}
