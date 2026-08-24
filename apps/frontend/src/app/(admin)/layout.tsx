import Link from 'next/link';
import { LogoutButton } from '@/components/LogoutButton';

/**
 * Admin chrome. src/middleware.ts already rejects any request under /admin/*
 * whose JWT role claim isn't 'admin' — this layout only handles presentation.
 */
export default function AdminLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex min-h-full">
      <aside className="w-56 border-r border-white/10 p-4 flex flex-col justify-between text-sm">
        <nav className="space-y-2">
          <p className="text-white/40 uppercase text-xs tracking-wide">Admin</p>
          <Link href="/admin" className="block">Overview</Link>
          <Link href="/admin/services" className="block">Services & Pricing</Link>
          <Link href="/admin/users" className="block">Users</Link>
          <Link href="/admin/providers" className="block">Providers</Link>
          <Link href="/admin/payments" className="block">Payments</Link>
          <Link href="/admin/fraud" className="block">Fraud & Risk</Link>
          <Link href="/admin/referrals" className="block">Referral Payouts</Link>
          <Link href="/admin/cms" className="block">Content</Link>
          <Link href="/admin/settings" className="block">Settings</Link>
        </nav>
        <LogoutButton />
      </aside>
      <main className="flex-1 p-6">{children}</main>
    </div>
  );
}
