'use client';

import { usePathname, useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import { Avatar } from '../Avatar';
import { ChevronDownIcon, LogoutIcon, MenuIcon } from '../icons';
import { ThemeToggle } from '../ThemeToggle';
import { useUiStore } from '@/stores/uiStore';

function breadcrumbLabel(pathname: string | null) {
  // Unlike the client-area TopBar, there are no dynamic [id]/[slug] routes
  // under /admin (edits happen in modals, not detail pages) — the last
  // segment is always a real, stable section name, e.g. "faq" from
  // /admin/cms/faq.
  const segment = pathname?.split('/').filter(Boolean).at(-1) ?? 'admin';
  if (segment === 'admin') return 'Overview';
  return segment.charAt(0).toUpperCase() + segment.slice(1);
}

export function AdminTopBar() {
  const pathname = usePathname();
  const router = useRouter();
  const [email, setEmail] = useState<string | null>(null);
  const [menuOpen, setMenuOpen] = useState(false);

  useEffect(() => {
    fetch('/api/me', { cache: 'no-store' })
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => setEmail(data?.email ?? null))
      .catch(() => setEmail(null));
  }, []);

  async function handleLogout() {
    try {
      await fetch('/api/auth/logout', { method: 'POST' });
    } catch {
      // best-effort — still leave the page even if the network call failed
    } finally {
      router.push('/login');
    }
  }

  return (
    <header className="flex shrink-0 items-center gap-2 border-b border-slate-200 bg-white px-3 py-3 sm:gap-4 sm:px-6 dark:border-slate-800 dark:bg-slate-900">
      <button
        type="button"
        onClick={() => useUiStore.getState().openSidebar()}
        aria-label="Open menu"
        className="shrink-0 rounded-lg p-2 text-slate-500 hover:bg-slate-50 lg:hidden dark:text-slate-400 dark:hover:bg-slate-800"
      >
        <MenuIcon width={20} height={20} />
      </button>

      <p className="min-w-0 truncate text-sm text-slate-400 dark:text-slate-500">
        Admin / <span className="font-medium text-slate-900 dark:text-slate-100">{breadcrumbLabel(pathname)}</span>
      </p>

      <div className="ml-auto flex shrink-0 items-center gap-2 sm:gap-3">
        <ThemeToggle />

        <div className="relative shrink-0">
          <button
            type="button"
            onClick={() => setMenuOpen((v) => !v)}
            className="flex items-center gap-1.5 rounded-lg p-1 text-slate-500 hover:bg-slate-50 dark:text-slate-400 dark:hover:bg-slate-800"
          >
            <Avatar name={email ?? '?'} size={28} />
            <ChevronDownIcon width={14} height={14} />
          </button>
          {menuOpen && (
            <>
              <div className="fixed inset-0 z-10 cursor-pointer" onClick={() => setMenuOpen(false)} />
              <div className="absolute right-0 z-20 mt-2 w-56 rounded-xl border border-slate-200 bg-white p-2 shadow-lg dark:border-slate-700 dark:bg-slate-900">
                <p className="truncate px-2 py-1.5 text-xs text-slate-500 dark:text-slate-400">{email ?? '—'}</p>
                <button
                  onClick={handleLogout}
                  className="flex w-full items-center gap-2 rounded-lg px-2 py-1.5 text-left text-sm text-slate-700 hover:bg-slate-50 dark:text-slate-300 dark:hover:bg-slate-800"
                >
                  <LogoutIcon width={16} height={16} /> Log out
                </button>
              </div>
            </>
          )}
        </div>
      </div>
    </header>
  );
}
