'use client';

import { useState } from 'react';
import { ToggleSwitch } from './ToggleSwitch';
import { CopyIcon, UndoIcon } from './icons';
import { toErrorMessage } from '@/lib/errorMessage';

interface WebhookState {
  hasWebhook: boolean;
  url: string | null;
  isActive: boolean;
}

/**
 * Self-service webhook config for the "Instant SMS Webhook URL" field —
 * used to be a local-only input with nothing behind it (docs/05-api/webhooks.md's
 * "no delivery code exists" gap); now backed by real CRUD + signed delivery
 * (see backend's webhooks module).
 */
export function WebhookPanel({ initial }: { initial: WebhookState }) {
  const [urlInput, setUrlInput] = useState(initial.url ?? '');
  const [hasWebhook, setHasWebhook] = useState(initial.hasWebhook);
  const [isActive, setIsActive] = useState(initial.isActive);
  const [secret, setSecret] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [saving, setSaving] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [testResult, setTestResult] = useState<{ ok: boolean; status?: number; error?: string } | null>(null);

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setTestResult(null);
    setSaving(true);
    try {
      const res = await fetch('/api/webhooks', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ url: urlInput.trim() }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(toErrorMessage(data.message, 'Could not save that URL.'));
        return;
      }
      setSecret(data.secret);
      setHasWebhook(true);
      setIsActive(true);
    } catch {
      setError('Could not reach the server. Please try again.');
    } finally {
      setSaving(false);
    }
  }

  async function handleRegenerateSecret() {
    setBusy(true);
    setError(null);
    try {
      const res = await fetch('/api/webhooks/regenerate-secret', { method: 'POST' });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(toErrorMessage(data.message, 'Could not regenerate the secret.'));
        return;
      }
      setSecret(data.secret);
      setCopied(false);
    } catch {
      setError('Could not reach the server. Please try again.');
    } finally {
      setBusy(false);
    }
  }

  async function handleToggleActive() {
    const next = !isActive;
    setIsActive(next); // optimistic — reverted below on failure
    setBusy(true);
    try {
      const res = await fetch('/api/webhooks', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ isActive: next }),
      });
      if (!res.ok) setIsActive(!next);
    } catch {
      setIsActive(!next);
    } finally {
      setBusy(false);
    }
  }

  async function handleRemove() {
    setBusy(true);
    setError(null);
    try {
      const res = await fetch('/api/webhooks', { method: 'DELETE' });
      if (res.ok) {
        setHasWebhook(false);
        setUrlInput('');
        setSecret(null);
        setTestResult(null);
      } else {
        const data = await res.json().catch(() => ({}));
        setError(toErrorMessage(data.message, 'Could not remove the webhook.'));
      }
    } catch {
      setError('Could not reach the server. Please try again.');
    } finally {
      setBusy(false);
    }
  }

  async function handleTest() {
    setBusy(true);
    setTestResult(null);
    try {
      const res = await fetch('/api/webhooks/test', { method: 'POST' });
      const data = await res.json().catch(() => ({}));
      setTestResult(res.ok ? data : { ok: false, error: toErrorMessage(data.message, 'Test failed.') });
    } catch {
      setTestResult({ ok: false, error: 'Could not reach the server. Please try again.' });
    } finally {
      setBusy(false);
    }
  }

  function handleCopy() {
    if (!secret) return;
    navigator.clipboard?.writeText(secret).then(() => {
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    });
  }

  return (
    <div>
      <form onSubmit={handleSave} className="flex items-center gap-2">
        <input
          value={urlInput}
          onChange={(e) => setUrlInput(e.target.value)}
          placeholder="https://your-server.com/webhooks/sms"
          className="w-full min-w-0 flex-1 rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-indigo-500/30 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100 dark:placeholder:text-slate-500"
        />
        <button
          type="submit"
          disabled={saving || !urlInput.trim()}
          className="shrink-0 rounded-lg bg-indigo-600 px-3.5 py-2 text-xs font-medium text-white hover:bg-indigo-500 disabled:opacity-50"
        >
          {saving ? 'Saving…' : hasWebhook ? 'Update' : 'Save'}
        </button>
      </form>
      <p className="mt-1.5 text-xs text-slate-400 dark:text-slate-500">
        We&apos;ll POST here the moment an SMS code arrives for one of your rentals, signed with an HMAC-SHA256
        secret so you can verify it&apos;s really us.
      </p>
      {error && <p className="mt-1.5 text-xs text-rose-600 dark:text-rose-400">{error}</p>}

      {secret && (
        <div className="mt-3 rounded-lg bg-slate-50 p-3 dark:bg-slate-800">
          <p className="text-xs font-medium text-slate-700 dark:text-slate-300">Signing secret</p>
          <div className="mt-1.5 flex items-center gap-2">
            <input
              readOnly
              value={secret}
              className="w-full min-w-0 flex-1 rounded-lg border border-slate-200 bg-white px-3 py-1.5 font-mono text-xs text-slate-700 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300"
            />
            <button
              onClick={handleCopy}
              className="flex shrink-0 items-center gap-1.5 rounded-lg bg-indigo-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-indigo-500"
            >
              <CopyIcon width={13} height={13} /> {copied ? 'Copied' : 'Copy'}
            </button>
          </div>
          <p className="mt-1.5 text-xs text-slate-400 dark:text-slate-500">Shown once — copy it now, it can’t be viewed again after you leave this page.</p>
        </div>
      )}

      {hasWebhook && (
        <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-3 dark:border-slate-800">
          <div className="flex items-center gap-3">
            <ToggleSwitch checked={isActive} onChange={handleToggleActive} disabled={busy} label={isActive ? 'Pause deliveries' : 'Resume deliveries'} />
            <span className="text-xs text-slate-500 dark:text-slate-400">{isActive ? 'Active' : 'Paused'}</span>
          </div>
          <div className="flex items-center gap-2">
            <button
              onClick={handleTest}
              disabled={busy}
              className="rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-medium text-slate-600 hover:bg-slate-50 disabled:opacity-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
            >
              Send test
            </button>
            <button
              onClick={handleRegenerateSecret}
              disabled={busy}
              className="flex items-center gap-1.5 rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-medium text-slate-600 hover:bg-slate-50 disabled:opacity-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
            >
              <UndoIcon width={12} height={12} /> Regenerate secret
            </button>
            <button
              onClick={handleRemove}
              disabled={busy}
              className="rounded-lg border border-rose-200 px-3 py-1.5 text-xs font-medium text-rose-600 hover:bg-rose-50 disabled:opacity-50 dark:border-rose-500/30 dark:text-rose-400 dark:hover:bg-rose-500/10"
            >
              Remove
            </button>
          </div>
        </div>
      )}

      {testResult && (
        <p className={`mt-2 text-xs ${testResult.ok ? 'text-emerald-600 dark:text-emerald-400' : 'text-rose-600 dark:text-rose-400'}`}>
          {testResult.ok
            ? `Test delivered successfully (status ${testResult.status}).`
            : `Test failed — ${testResult.error ?? `status ${testResult.status}`}`}
        </p>
      )}
    </div>
  );
}
