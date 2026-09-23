'use client';

import { useState } from 'react';
import { RichTextEditor } from './RichTextEditor';
import { useCurrentRole } from '@/hooks/useCurrentRole';

interface StaticPage {
  slug: string;
  title: string;
  content: string;
}

const SLUG_LABELS: Record<string, string> = {
  about: 'About',
  terms: 'Terms and Conditions',
  'privacy-policy': 'Privacy Policy',
};

export function AdminPagesClient({ initialPages }: { initialPages: StaticPage[] }) {
  const role = useCurrentRole();
  const canMutate = role !== 'staff';
  const [activeSlug, setActiveSlug] = useState(initialPages[0]?.slug ?? 'about');
  const [pages, setPages] = useState<Record<string, { title: string; content: string }>>(
    Object.fromEntries(initialPages.map((p) => [p.slug, { title: p.title, content: p.content }])),
  );
  const [saving, setSaving] = useState(false);
  const [status, setStatus] = useState<string | null>(null);

  const current = pages[activeSlug] ?? { title: '', content: '' };

  function updateCurrent(patch: Partial<{ title: string; content: string }>) {
    setPages((prev) => ({ ...prev, [activeSlug]: { ...prev[activeSlug], ...patch } }));
  }

  async function handleSave() {
    setSaving(true);
    setStatus(null);
    try {
      const res = await fetch(`/api/admin/pages/${activeSlug}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(current),
      });
      const data = await res.json().catch(() => ({}));
      setStatus(res.ok ? 'Saved.' : (data.message ?? 'Could not save.'));
    } catch {
      setStatus('Could not reach the server. Please try again.');
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="mx-auto max-w-3xl">
      <div className="mb-4 flex gap-2 border-b border-slate-200 dark:border-slate-800">
        {Object.keys(SLUG_LABELS).map((slug) => (
          <button
            key={slug}
            onClick={() => {
              setActiveSlug(slug);
              setStatus(null);
            }}
            className={`border-b-2 px-3 pb-2 text-sm font-medium ${
              activeSlug === slug
                ? 'border-indigo-600 text-slate-900 dark:text-slate-100'
                : 'border-transparent text-slate-500 dark:text-slate-400'
            }`}
          >
            {SLUG_LABELS[slug]}
          </button>
        ))}
      </div>

      <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900">
        {canMutate ? (
          <>
            <div className="mb-4">
              <label className="mb-1 block text-sm text-slate-600 dark:text-slate-400">Page title</label>
              <input
                value={current.title}
                onChange={(e) => updateCurrent({ title: e.target.value })}
                className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
              />
            </div>

            <div>
              <label className="mb-1 block text-sm text-slate-600 dark:text-slate-400">Content</label>
              <RichTextEditor value={current.content} onChange={(html) => updateCurrent({ content: html })} />
            </div>

            {status && <p className="mt-3 text-sm text-slate-600 dark:text-slate-400">{status}</p>}

            <button
              onClick={handleSave}
              disabled={saving}
              className="mt-4 rounded-lg bg-indigo-600 px-4 py-2 text-sm font-medium text-white hover:bg-indigo-500 disabled:opacity-50"
            >
              {saving ? 'Saving…' : 'Save'}
            </button>
          </>
        ) : (
          <div className="space-y-1">
            <p className="text-sm font-medium text-slate-900 dark:text-slate-100">{current.title}</p>
            <p className="text-xs text-slate-400 dark:text-slate-500">Editing this page requires admin access. View only.</p>
          </div>
        )}
      </div>
    </div>
  );
}
