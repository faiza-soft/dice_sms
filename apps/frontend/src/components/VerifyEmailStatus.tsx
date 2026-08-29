'use client';

import { useSearchParams } from 'next/navigation';
import { useEffect, useState } from 'react';

export function VerifyEmailStatus() {
  const searchParams = useSearchParams();
  const token = searchParams.get('token');
  const [status, setStatus] = useState<'checking' | 'success' | 'error'>('checking');
  const [message, setMessage] = useState('Verifying your email…');

  useEffect(() => {
    if (!token) {
      setStatus('error');
      setMessage('This verification link is missing its token.');
      return;
    }

    fetch('/api/auth/verify-email', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ token }),
    })
      .then(async (res) => {
        const data = await res.json();
        if (!res.ok) {
          setStatus('error');
          setMessage(data.message ?? 'This verification link is invalid or has expired.');
          return;
        }
        setStatus('success');
        setMessage(data.message ?? 'Email verified.');
      })
      .catch(() => {
        setStatus('error');
        setMessage('Could not reach the server. Please try again.');
      });
  }, [token]);

  return (
    <p className={status === 'error' ? 'text-sm text-rose-400' : 'text-sm text-slate-300'}>
      {message}
      {status === 'success' && (
        <>
          {' '}
          <a href="/login" className="underline text-cyan-400">
            Log in
          </a>
        </>
      )}
    </p>
  );
}
