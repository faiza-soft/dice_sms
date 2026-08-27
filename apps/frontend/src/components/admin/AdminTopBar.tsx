'use client';

import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import { Avatar } from '../Avatar';
import { ChevronDownIcon, DashboardIcon, LogoutIcon } from '../icons';

function breadcrumbLabel(pathname: string | null) {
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
    await fetch('/api/auth/logout', { method: 'POST' });
    router.push('/login');
  }

  return (
    <header className="flex shrink-0 items-center gap-4 border-b border-slate-200 bg-white px-6 py-3">
      <p className="text-sm text-slate-400">
        Admin / <span className="font-medium text-slate-900">{breadcrumbLabel(pathname)}</span>
      </p>

      <div className="relative ml-auto">
        <button
          type="button"
          onClick={() => setMenuOpen((v) => !v)}
          className="flex items-center gap-1.5 rounded-lg p-1 text-slate-500 hover:bg-slate-50"
        >
          <Avatar name={email ?? '?'} size={28} />
          <ChevronDownIcon width={14} height={14} />
        </button>
        {menuOpen && (
          <>
            <div className="fixed inset-0 z-10" onClick={() => setMenuOpen(false)} />
            <div className="absolute right-0 z-20 mt-2 w-56 rounded-xl border border-slate-200 bg-white p-2 shadow-lg">
              <p className="truncate px-2 py-1.5 text-xs text-slate-500">{email ?? '—'}</p>
              <Link
                href="/dashboard"
                onClick={() => setMenuOpen(false)}
                className="flex w-full items-center gap-2 rounded-lg px-2 py-1.5 text-left text-sm text-slate-700 hover:bg-slate-50"
              >
                <DashboardIcon width={16} height={16} /> Client Dashboard
              </Link>
              <button
                onClick={handleLogout}
                className="flex w-full items-center gap-2 rounded-lg px-2 py-1.5 text-left text-sm text-slate-700 hover:bg-slate-50"
              >
                <LogoutIcon width={16} height={16} /> Log out
              </button>
            </div>
          </>
        )}
      </div>
    </header>
  );
}
