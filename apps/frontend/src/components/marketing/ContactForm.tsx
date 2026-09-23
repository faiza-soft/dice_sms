'use client';

import { useState } from 'react';
import { toErrorMessage } from '@/lib/errorMessage';

/**
 * 400/422 bodies carry Nest ValidationPipe's own field-level messages,
 * written to be shown to whoever filled in the form — real backend text is
 * safe and useful there. 429/5xx bodies don't: a 429's `message` is Nest's
 * own ThrottlerException string ("ThrottlerException: Too Many Requests"),
 * and a 500's could be anything up to a raw internal error — neither is
 * "intended for end users", so those two always get a fixed, friendly
 * message regardless of what the backend actually sent.
 */
async function extractContactError(res: Response): Promise<string> {
  if (res.status === 429) return 'Too many requests. Please try again in a minute.';
  if (res.status >= 500) return "We couldn't send your message right now. Please try again.";
  const data = await res.json().catch(() => null);
  return toErrorMessage(data?.message, 'Please check your email and message and try again.');
}

/** Email + Message only (no Name field) — matches the reference contact-page design. Submits to our own backend (POST /contact), so every message lands in the admin panel's Contact Messages inbox for a real reply. */
export function ContactForm() {
  const [email, setEmail] = useState('');
  const [message, setMessage] = useState('');
  const [status, setStatus] = useState<'idle' | 'sending' | 'sent' | 'error'>('idle');
  const [errorMessage, setErrorMessage] = useState('');

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setStatus('sending');
    try {
      const res = await fetch('/api/contact', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, message }),
      });
      if (!res.ok) {
        setErrorMessage(await extractContactError(res));
        setStatus('error');
        return;
      }
      setStatus('sent');
      setMessage('');
    } catch {
      setErrorMessage('Could not reach the server. Please try again.');
      setStatus('error');
    }
  }

  if (status === 'sent') {
    return (
      <div className="rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-6 text-center text-sm text-emerald-700 dark:border-emerald-500/20 dark:bg-emerald-500/10 dark:text-emerald-400">
        Message sent — our support team will reply to {email} soon.
      </div>
    );
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      <div>
        <input
          type="email"
          required
          placeholder="Email"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          className="w-full rounded-lg border border-slate-200 bg-white px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-indigo-500/30 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100 dark:placeholder:text-slate-500"
        />
      </div>
      <div>
        <textarea
          required
          rows={5}
          placeholder="Message"
          value={message}
          onChange={(e) => setMessage(e.target.value)}
          className="w-full rounded-lg border border-slate-200 bg-white px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-indigo-500/30 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100 dark:placeholder:text-slate-500"
        />
      </div>
      {status === 'error' && (
        <p className="text-sm text-rose-600 dark:text-rose-400">{errorMessage}</p>
      )}
      <button
        type="submit"
        disabled={status === 'sending'}
        className="w-full rounded-lg bg-indigo-600 py-2.5 font-medium text-white shadow-md shadow-indigo-600/20 transition-colors hover:bg-indigo-500 disabled:cursor-not-allowed disabled:opacity-50"
      >
        {status === 'sending' ? 'Sending…' : 'Send'}
      </button>
      <p className="text-center text-xs text-slate-400 dark:text-slate-500">Goes straight to our support team.</p>
    </form>
  );
}
