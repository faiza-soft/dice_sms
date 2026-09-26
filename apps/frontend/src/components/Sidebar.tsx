'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import type { ReactNode } from 'react';
import { ActiveRentalsBadge } from './ActiveRentalsBadge';
import { CarrierStatus } from './CarrierStatus';
import { useUiStore } from '@/stores/uiStore';
import {
  DashboardIcon,
  GlobeIcon,
  GridIcon,
  HistoryIcon,
  NewspaperIcon,
  UserCircleIcon,
  UsersIcon,
  WalletIcon,
  XIcon,
} from './icons';

interface NavItem {
  href: string;
  label: string;
  icon: ReactNode;
  badge?: ReactNode;
  /** Set false for an item that shares another item's href (e.g. Payments → /wallet) so only the "real" item for that page lights up. */
  matchActive?: boolean;
}

interface NavGroup {
  label: string;
  items: NavItem[];
}

const NAV_GROUPS: NavGroup[] = [
  {
    label: 'Main',
    items: [{ href: '/dashboard', label: 'Dashboard', icon: <DashboardIcon /> }],
  },
  {
    label: 'Rentals & Service',
    items: [
      { href: '/rentals', label: 'Rentals', icon: <HistoryIcon />, badge: <ActiveRentalsBadge /> },
      { href: '/services', label: 'Services', icon: <GridIcon /> },
      {
        href: '/esim',
        label: 'eSIM',
        icon: <GlobeIcon />,
        // Design preview only — no live eSIM provider is wired up yet, see EsimClient.tsx.
        badge: (
          <span className="ml-auto rounded-full bg-amber-500/15 px-1.5 py-0.5 text-[10px] font-semibold leading-none text-amber-500">
            Preview
          </span>
        ),
      },
    ],
  },
  {
    label: 'Wallet',
    items: [{ href: '/wallet', label: 'Wallet', icon: <WalletIcon /> }],
  },
  {
    label: 'Other',
    items: [
      { href: '/referrals', label: 'Referrals', icon: <UsersIcon /> },
      { href: '/news', label: 'News', icon: <NewspaperIcon /> },
      { href: '/profile', label: 'Profile', icon: <UserCircleIcon /> },
    ],
  },
];

export function Sidebar() {
  const pathname = usePathname();
  const sidebarOpen = useUiStore((s) => s.sidebarOpen);
  const closeSidebar = useUiStore((s) => s.closeSidebar);

  return (
    <>
      {/* Backdrop — mobile/tablet only, sits behind the drawer and above page content. */}
      {sidebarOpen && (
        <div
          className="fixed inset-0 z-40 cursor-pointer bg-slate-900/60 lg:hidden"
          onClick={closeSidebar}
          aria-hidden="true"
        />
      )}
      <aside
        className={`fixed inset-y-0 left-0 z-50 flex h-full w-64 shrink-0 -translate-x-full flex-col overflow-y-auto border-r border-slate-800/60 bg-slate-950 px-3 py-4 transition-transform duration-200 ease-out lg:static lg:z-auto lg:w-60 lg:translate-x-0 ${
          sidebarOpen ? 'translate-x-0' : ''
        }`}
      >
        <div className="mb-6 flex items-center gap-2 px-2">
          <Link href="/dashboard" className="flex min-w-0 flex-1 items-center gap-2">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src="/logo-mark.png" alt="" width={36} height={36} className="shrink-0 object-contain" />
            <div className="min-w-0 flex-1">
              <p className="text-sm font-bold uppercase leading-tight tracking-wide text-white">Dice SMS</p>
              <p className="text-[13px] leading-tight tracking-[2px] text-slate-500">Virtual Number Hub</p>
            </div>
          </Link>
          <button
            type="button"
            onClick={closeSidebar}
            aria-label="Close menu"
            className="shrink-0 rounded-lg p-1.5 text-slate-500 hover:bg-slate-900 hover:text-slate-200 lg:hidden"
          >
            <XIcon width={18} height={18} />
          </button>
        </div>

        <nav className="flex-1 space-y-5">
          {NAV_GROUPS.map((group) => (
            <div key={group.label}>
              <p className="mb-1.5 px-2 text-[11px] font-medium uppercase tracking-wider text-slate-500">
                {group.label}
              </p>
              <div className="space-y-0.5">
                {group.items.map((item) => {
                  const active =
                    item.matchActive !== false &&
                    (pathname === item.href || pathname?.startsWith(`${item.href}/`));
                  return (
                    <Link
                      key={item.label}
                      href={item.href}
                      onClick={closeSidebar}
                      className={`flex items-center gap-2.5 rounded-lg px-2.5 py-2 text-sm font-medium transition-colors ${
                        active ? 'bg-slate-800 text-white' : 'text-slate-400 hover:bg-slate-900 hover:text-slate-200'
                      }`}
                    >
                      {item.icon}
                      {item.label}
                      {item.badge}
                    </Link>
                  );
                })}
              </div>
            </div>
          ))}
        </nav>

        <div className="mt-4">
          <CarrierStatus />
        </div>
      </aside>
    </>
  );
}
