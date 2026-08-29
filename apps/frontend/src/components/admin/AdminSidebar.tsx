'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import {
  CodeIcon,
  DashboardIcon,
  FileIcon,
  HistoryIcon,
  LayersIcon,
  LockIcon,
  MessageSquareIcon,
  SettingsIcon,
  ShieldIcon,
  TagIcon,
  TrendingUpIcon,
  UsersIcon,
  WalletIcon,
  type IconProps,
} from '../icons';

interface NavItem {
  href: string;
  label: string;
  icon: (props: IconProps) => React.ReactElement;
  exact?: boolean;
}

const NAV_GROUPS: { label: string; items: NavItem[] }[] = [
  {
    label: 'Main',
    items: [{ href: '/admin', label: 'Overview', icon: DashboardIcon, exact: true }],
  },
  {
    label: 'Catalog',
    items: [
      { href: '/admin/services', label: 'Services & Pricing', icon: TagIcon },
      { href: '/admin/providers', label: 'Providers', icon: LayersIcon },
      { href: '/admin/suggestions', label: 'Service Suggestions', icon: MessageSquareIcon },
    ],
  },
  {
    label: 'Accounts',
    items: [
      { href: '/admin/users', label: 'Users', icon: UsersIcon },
      { href: '/admin/payments', label: 'Payments', icon: WalletIcon },
      { href: '/admin/referrals', label: 'Referral Payouts', icon: TrendingUpIcon },
    ],
  },
  {
    label: 'Content',
    items: [
      { href: '/admin/cms', label: 'Announcement Banner', icon: FileIcon, exact: true },
      { href: '/admin/cms/faq', label: 'FAQ', icon: MessageSquareIcon },
      { href: '/admin/cms/features', label: 'Features', icon: LayersIcon },
      { href: '/admin/cms/pages', label: 'Pages', icon: CodeIcon },
      { href: '/admin/cms/blog', label: 'Blog', icon: HistoryIcon },
    ],
  },
  {
    label: 'Operations',
    items: [
      { href: '/admin/fraud', label: 'Fraud & Risk', icon: ShieldIcon },
      { href: '/admin/audit-log', label: 'Audit Log', icon: LockIcon },
      { href: '/admin/settings', label: 'Settings', icon: SettingsIcon },
    ],
  },
];

export function AdminSidebar() {
  const pathname = usePathname();

  return (
    <aside className="flex h-full w-60 shrink-0 flex-col overflow-y-auto border-r border-slate-800/60 bg-slate-950 px-3 py-4">
      <div className="mb-6 flex items-center gap-2 px-2">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/logo-mark.png" alt="" width={36} height={36} className="shrink-0 object-contain" />
        <div>
          <p className="text-sm font-semibold leading-tight text-white">DiceSMS</p>
          <p className="text-[11px] leading-tight text-slate-500">Admin</p>
        </div>
      </div>

      <nav className="flex-1 space-y-5">
        {NAV_GROUPS.map((group) => (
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
                    className={`flex items-center gap-2.5 rounded-lg px-2.5 py-2 text-sm font-medium transition-colors ${
                      active ? 'bg-indigo-600 text-white' : 'text-slate-400 hover:bg-slate-900 hover:text-slate-200'
                    }`}
                  >
                    <item.icon width={17} height={17} />
                    {item.label}
                  </Link>
                );
              })}
            </div>
          </div>
        ))}
      </nav>
    </aside>
  );
}
