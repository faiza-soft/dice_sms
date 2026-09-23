'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { KeyIcon, CopyIcon, CheckIcon } from '../icons';

interface Me {
  hasApiKey: boolean;
}

/**
 * Real, user-state-aware — not a static blurb. A raw API key is only ever
 * returned once, at generation time (see auth.service.ts's regenerateApiKey
 * docstring: only the hash is persisted), so "show my existing key" isn't
 * something any UI can do, here or on the Profile page. What this card can
 * honestly do: know whether you're signed in, know whether you already have
 * a key, and let you generate/regenerate one right here — with the new key
 * shown exactly once, same as everywhere else it's issued.
 */
export function ApiKeySidebarCard() {
  const [me, setMe] = useState<Me | null | undefined>(undefined); // undefined = loading, null = signed out
  const [newKey, setNewKey] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [copied, setCopied] = useState(false);
  const [confirmRegen, setConfirmRegen] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    fetch('/api/me', { cache: 'no-store' })
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => setMe(data ? { hasApiKey: !!data.hasApiKey } : null))
      .catch(() => setMe(null));
  }, []);

  async function handleGenerate() {
    setBusy(true);
    setError(null);
    try {
      const res = await fetch('/api/me/api-key', { method: 'POST' });
      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        setError(data.message ?? 'Could not generate a key. Please try again.');
        return;
      }
      const data = await res.json();
      setNewKey(data.apiKey);
      setMe({ hasApiKey: true });
    } catch {
      setError('Could not reach the server. Please try again.');
    } finally {
      setBusy(false);
      setConfirmRegen(false);
    }
  }

  function handleCopy() {
    if (!newKey) return;
    navigator.clipboard?.writeText(newKey).catch(() => undefined);
    setCopied(true);
    setTimeout(() => setCopied(false), 1500);
  }

  return (
    <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm dark:border-slate-700 dark:bg-slate-900">
      <div className="flex items-center justify-between">
        <span className="flex items-center gap-2 text-xs font-semibold text-slate-500 dark:text-slate-400">
          <KeyIcon width={13} height={13} /> YOUR API KEY
        </span>
        {me?.hasApiKey && !newKey && (
          <span className="rounded bg-emerald-50 px-1.5 py-0.5 text-[10px] font-bold text-emerald-600 dark:bg-emerald-500/10 dark:text-emerald-400">ACTIVE</span>
        )}
      </div>

      {error && <p className="mt-2 text-xs text-rose-600 dark:text-rose-400">{error}</p>}

      {me === undefined && <p className="mt-2 text-xs text-slate-400 dark:text-slate-500">Checking your account…</p>}

      {me === null && (
        <p className="mt-2 text-xs text-slate-500 dark:text-slate-400">
          <Link href="/signup" className="font-medium text-indigo-600 hover:underline dark:text-indigo-400">
            Sign up
          </Link>{' '}
          to get one — it&apos;s only shown once, and you can rotate it any time.
        </p>
      )}

      {me && newKey && (
        <>
          <p className="mt-2 text-xs font-semibold text-rose-600 dark:text-rose-400">Copy this now — it won&apos;t be shown again.</p>
          <button
            type="button"
            onClick={handleCopy}
            className="mt-2 flex w-full items-center justify-between gap-2 rounded-md border border-slate-200 bg-slate-50 px-2.5 py-2 font-mono text-[11px] text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-slate-700"
            title="Copy"
          >
            <span className="truncate">{newKey}</span>
            {copied ? <CheckIcon width={13} height={13} className="shrink-0 text-emerald-500" /> : <CopyIcon width={13} height={13} className="shrink-0 text-slate-400 dark:text-slate-500" />}
          </button>
        </>
      )}

      {me && !newKey && !me.hasApiKey && (
        <>
          <p className="mt-2 text-xs text-slate-500 dark:text-slate-400">
            You haven&apos;t generated one yet — shown once, and you can rotate it any time from your{' '}
            <Link href="/profile" className="font-medium text-indigo-600 hover:underline dark:text-indigo-400">
              Profile page
            </Link>{' '}
            too.
          </p>
          <button
            type="button"
            onClick={handleGenerate}
            disabled={busy}
            className="mt-3 w-full rounded-md bg-indigo-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-indigo-500 disabled:opacity-50"
          >
            {busy ? 'Generating…' : 'Generate key'}
          </button>
        </>
      )}

      {me && !newKey && me.hasApiKey && (
        <>
          <p className="mt-2 text-xs text-slate-500 dark:text-slate-400">
            Already generated — pass it as the <code className="rounded bg-slate-100 px-1 py-0.5 dark:bg-slate-800">api_key</code> parameter on every request. It&apos;s
            never shown again after generation, so regenerate if you&apos;ve lost it.
          </p>
          {!confirmRegen ? (
            <button
              type="button"
              onClick={() => setConfirmRegen(true)}
              className="mt-3 w-full rounded-md border border-slate-200 px-3 py-1.5 text-xs font-medium text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-400 dark:hover:bg-slate-800"
            >
              Regenerate
            </button>
          ) : (
            <div className="mt-3 rounded-md border border-amber-200 bg-amber-50 p-2.5 dark:border-amber-500/20 dark:bg-amber-500/10">
              <p className="text-[11px] text-amber-700 dark:text-amber-400">This immediately invalidates your current key. Continue?</p>
              <div className="mt-2 flex gap-2">
                <button
                  type="button"
                  onClick={handleGenerate}
                  disabled={busy}
                  className="rounded-md bg-amber-600 px-2.5 py-1 text-[11px] font-medium text-white hover:bg-amber-500 disabled:opacity-50"
                >
                  {busy ? 'Regenerating…' : 'Yes, regenerate'}
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmRegen(false)}
                  className="rounded-md px-2.5 py-1 text-[11px] font-medium text-slate-500 hover:bg-white dark:text-slate-400 dark:hover:bg-slate-800"
                >
                  Cancel
                </button>
              </div>
            </div>
          )}
        </>
      )}
    </div>
  );
}
