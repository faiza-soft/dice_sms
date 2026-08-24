import Link from 'next/link';

/**
 * Chrome for any logged-in user. Access to everything under this group is
 * already enforced by src/middleware.ts before this layout ever renders —
 * this file only needs to worry about presentation, not auth.
 */
export default function ClientLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex min-h-full">
      <aside className="w-56 border-r border-white/10 p-4 space-y-2 text-sm">
        <Link href="/dashboard" className="block">Dashboard</Link>
        <Link href="/wallet" className="block">Wallet</Link>
        <Link href="/history" className="block">History</Link>
        <Link href="/referrals" className="block">Referrals</Link>
        <Link href="/profile" className="block">Profile</Link>
      </aside>
      <main className="flex-1 p-6">{children}</main>
    </div>
  );
}
