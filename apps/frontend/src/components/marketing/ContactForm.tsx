'use client';

import { useState } from 'react';

const SUPPORT_EMAIL = 'support@dicesms.com';

/** Email + Message only (no Name field) — matches the reference contact-page design. Opens the visitor's own email client with everything pre-filled, addressed to the one real inbox DiceSMS's support team watches. */
export function ContactForm() {
  const [email, setEmail] = useState('');
  const [message, setMessage] = useState('');

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    const subject = encodeURIComponent('Support request from a DiceSMS visitor');
    const body = encodeURIComponent(`${message}\n\n— Reply to: ${email}`);
    window.location.href = `mailto:${SUPPORT_EMAIL}?subject=${subject}&body=${body}`;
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
      <button
        type="submit"
        className="w-full rounded-lg bg-indigo-600 py-2.5 font-medium text-white shadow-md shadow-indigo-600/20 transition-colors hover:bg-indigo-500"
      >
        Send
      </button>
      <p className="text-center text-xs text-slate-400 dark:text-slate-500">Opens your email client with this message pre-filled.</p>
    </form>
  );
}
