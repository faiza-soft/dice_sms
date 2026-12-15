'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useCurrentRole } from '@/hooks/useCurrentRole';
import { CarrierStatus } from '../CarrierStatus';
import { useUiStore } from '@/stores/uiStore';
import {
  CreditCardIcon,
  DashboardIcon,
  FileIcon,
  HistoryIcon,
  LayersIcon,
  LockIcon,
  MailIcon,
  MessageSquareIcon,
  SettingsIcon,
  ShieldIcon,
  TagIcon,
  TrendingUpIcon,
  UsersIcon,
  WalletIcon,
  XIcon,
  type IconProps,
} from '../icons';

interface NavItem {
  href: string;
  label: string;
  icon: (props: IconProps) => React.ReactElement;
  exact?: boolean;
  /** Matches the backend's StaffOrAdmin()/AdminOnly() split — see admin-*.controller.ts. Defaults to admin-only. */
  staffVisible?: boolean;
}

const NAV_GROUPS: { label: string; items: NavItem[] }[] = [
  {
    label: 'Main',
    items: [{ href: '/admin', label: 'Overview', icon: DashboardIcon, exact: true, staffVisible: true }],
  },
  {
    label: 'Catalog',
    items: [
      { href: '/admin/services', label: 'Services & Pricing', icon: TagIcon },
      { href: '/admin/providers', label: 'Providers', icon: LayersIcon },
    ],
  },
  {
    label: 'Accounts',
    items: [
      { href: '/admin/users', label: 'Users', icon: UsersIcon, staffVisible: true },
      { href: '/admin/payments', label: 'Payments', icon: WalletIcon, staffVisible: true },
      { href: '/admin/payment-gateways', label: 'Payment Gateways', icon: CreditCardIcon },
      { href: '/admin/manual-deposits', label: 'Manual Deposits', icon: FileIcon, staffVisible: true },
      { href: '/admin/referrals', label: 'Referral Payouts', icon: TrendingUpIcon, staffVisible: true },
    ],
  },
  {
    label: 'Content',
    items: [
      { href: '/admin/cms', label: 'Announcement Banner', icon: FileIcon, exact: true },
      { href: '/admin/cms/faq', label: 'FAQ', icon: MessageSquareIcon },
      { href: '/admin/cms/contact', label: 'Contact Messages', icon: MailIcon },
      { href: '/admin/cms/blog', label: 'Blog', icon: HistoryIcon },
    ],
  },
  {
    label: 'Operations',
    items: [
      { href: '/admin/fraud', label: 'Fraud & Risk', icon: ShieldIcon },
      { href: '/admin/audit-log', label: 'Audit Log', icon: LockIcon, staffVisible: true },
      { href: '/admin/settings', label: 'Settings', icon: SettingsIcon },
    ],
  },
];

export function AdminSidebar() {
  const pathname = usePathname();
  const role = useCurrentRole();
  const sidebarOpen = useUiStore((s) => s.sidebarOpen);
  const closeSidebar = useUiStore((s) => s.closeSidebar);
  // While role is still loading (null), show everything — admin is the
  // common case and shouldn't see a flash of a half-empty sidebar; staff
  // sees the list narrow down a moment after it loads, same trade-off
  // RoleGuard makes elsewhere for the same reason.
  const isStaff = role === 'staff';

  const visibleGroups = NAV_GROUPS.map((group) => ({
    ...group,
    items: group.items.filter((item) => !isStaff || item.staffVisible),
  })).filter((group) => group.items.length > 0);

  return (
    <>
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
          <Link href="/admin" className="flex min-w-0 flex-1 items-center gap-2">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src="/logo-mark.png" alt="" width={36} height={36} className="shrink-0 object-contain" />
            <div className="min-w-0 flex-1">
              <p className="text-sm font-bold uppercase leading-tight tracking-wide text-white">Dice SMS</p>
              <p className="text-[13px] leading-tight tracking-[2px] text-slate-500">Admin</p>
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
          {visibleGroups.map((group) => (
            <div key={group.label}>
              <p className="mb-1.5 px-2 text-[11px] font-medium uppercase tracking-wider text-slate-500">
                {group.label}
              </p>
              <div className="space-y-0.5">
                {group.items.map((item) => {
                  const active = item.exact ? pathname === item.href : pathname?.startsWith(item.href);
                  return (
                    <Link
                      key={item.href}
                      href={item.href}
                      onClick={closeSidebar}
                      className={`flex items-center gap-2.5 rounded-lg px-2.5 py-2 text-sm font-medium transition-colors ${
                        active ? 'bg-slate-800 text-white' : 'text-slate-400 hover:bg-slate-900 hover:text-slate-200'
                      }`}
                    >
                      <item.icon width={18} height={18} />
                      {item.label}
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
