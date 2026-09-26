'use client';

import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import { Avatar } from './Avatar';
import { AddFundsModal } from './AddFundsModal';
import { NotificationsBell } from './dashboard/NotificationsBell';
import { ChevronDownIcon, LogoutIcon, MenuIcon, ShieldIcon } from './icons';
import { ThemeToggle } from './ThemeToggle';
import { formatPrice } from '@/lib/format';
import { useWalletPolling, useWalletStore } from '@/stores/walletStore';
import { useUiStore } from '@/stores/uiStore';

// Segments whose real display name doesn't follow simple
// capitalize-first-letter rules (a branded acronym, mixed casing, etc).
const BREADCRUMB_OVERRIDES: Record<string, string> = {
  esim: 'eSIM',
};

function breadcrumbLabel(pathname: string | null) {
  // The *first* segment, not the last — a detail route like /news/some-slug
  // should still show "News" in the breadcrumb, not the slug itself
  // capitalized into something like "Some-slug".
  const segment = pathname?.split('/').filter(Boolean).at(0) ?? 'dashboard';
  return BREADCRUMB_OVERRIDES[segment] ?? segment.charAt(0).toUpperCase() + segment.slice(1);
}

export function TopBar() {
  const pathname = usePathname();
  const router = useRouter();
  const balanceCents = useWalletStore((s) => s.balanceCents);
  useWalletPolling();
  const [email, setEmail] = useState<string | null>(null);
  const [avatarUrl, setAvatarUrl] = useState<string | null>(null);
  const [role, setRole] = useState<string | null>(null);
  const [menuOpen, setMenuOpen] = useState(false);
  const [addFundsOpen, setAddFundsOpen] = useState(false);

  useEffect(() => {
    useWalletStore.getState().refresh();
  }, []);

  useEffect(() => {
    fetch('/api/me', { cache: 'no-store' })
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        setEmail(data?.email ?? null);
        setAvatarUrl(data?.avatarUrl ?? null);
        setRole(data?.role ?? null);
      })
      .catch(() => {
        setEmail(null);
        setAvatarUrl(null);
        setRole(null);
      });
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

      <p className="hidden shrink-0 text-sm text-slate-400 lg:block dark:text-slate-500">
        Platform / <span className="font-medium text-slate-900 dark:text-slate-100">{breadcrumbLabel(pathname)}</span>
      </p>

      <div className="ml-auto flex min-w-0 items-center gap-2 sm:gap-3">
        <NotificationsBell />

        <ThemeToggle />

        <div className="hidden shrink-0 items-center gap-2 rounded-lg border border-slate-200 px-3 py-1.5 text-sm sm:flex dark:border-slate-700">
          <span className="text-slate-500 dark:text-slate-400">Balance</span>
          <span className="font-semibold tabular-nums text-slate-900 dark:text-slate-100">
            {balanceCents !== null ? formatPrice(balanceCents) : '—'}
          </span>
        </div>

        <button
          type="button"
          onClick={() => setAddFundsOpen(true)}
          className="shrink-0 whitespace-nowrap rounded-lg bg-indigo-600 px-2.5 py-2 text-sm font-medium text-white hover:bg-indigo-500 sm:px-3.5"
        >
          <span className="sm:hidden">+ Add</span>
          <span className="hidden sm:inline">+ Add Funds</span>
        </button>

        <div className="relative shrink-0">
          <button
            type="button"
            onClick={() => setMenuOpen((v) => !v)}
            className="flex items-center gap-1.5 rounded-lg p-1 text-slate-500 hover:bg-slate-50 dark:text-slate-400 dark:hover:bg-slate-800"
          >
            <Avatar name={email ?? '?'} src={avatarUrl} size={28} />
            <ChevronDownIcon width={14} height={14} />
          </button>
          {menuOpen && (
            <>
              <div className="fixed inset-0 z-10 cursor-pointer" onClick={() => setMenuOpen(false)} />
              <div className="absolute right-0 z-20 mt-2 w-56 rounded-xl border border-slate-200 bg-white p-2 shadow-lg dark:border-slate-700 dark:bg-slate-900">
                <p className="truncate px-2 py-1.5 text-xs text-slate-500 dark:text-slate-400">{email ?? '—'}</p>
                {role === 'admin' && (
                  <Link
                    href="/admin"
                    onClick={() => setMenuOpen(false)}
                    className="flex w-full items-center gap-2 rounded-lg px-2 py-1.5 text-left text-sm text-slate-700 hover:bg-slate-50 dark:text-slate-300 dark:hover:bg-slate-800"
                  >
                    <ShieldIcon width={16} height={16} /> Admin Panel
                  </Link>
                )}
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

      {addFundsOpen && (
        <AddFundsModal
          onClose={() => setAddFundsOpen(false)}
          onDeposited={() => useWalletStore.getState().refresh()}
          onTransferred={() => useWalletStore.getState().refresh()}
        />
      )}
    </header>
  );
}
