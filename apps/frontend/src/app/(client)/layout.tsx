import Link from 'next/link';
import { LogoutButton } from '@/components/LogoutButton';

/**
 * Chrome for any logged-in user. Access to everything under this group is
 * already enforced by src/middleware.ts before this layout ever renders —
 * this file only needs to worry about presentation, not auth.
 */
export default function ClientLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex min-h-full">
      <aside className="w-56 border-r border-white/10 p-4 flex flex-col justify-between text-sm">
        <nav className="space-y-2">
          <Link href="/dashboard" className="block">Dashboard</Link>
          <Link href="/wallet" className="block">Wallet</Link>
          <Link href="/history" className="block">History</Link>
          <Link href="/referrals" className="block">Referrals</Link>
          <Link href="/profile" className="block">Profile</Link>
        </nav>
        <LogoutButton />
      </aside>
      <main className="flex-1 p-6">{children}</main>
    </div>
  );
}
