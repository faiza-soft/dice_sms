import Link from 'next/link';

/**
 * Admin chrome. src/middleware.ts already rejects any request under /admin/*
 * whose JWT role claim isn't 'admin' — this layout only handles presentation.
 */
export default function AdminLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex min-h-full">
      <aside className="w-56 border-r border-white/10 p-4 space-y-2 text-sm">
        <p className="text-white/40 uppercase text-xs tracking-wide">Admin</p>
        <Link href="/admin" className="block">Overview</Link>
        <Link href="/admin/services" className="block">Services & Pricing</Link>
        <Link href="/admin/users" className="block">Users</Link>
      </aside>
      <main className="flex-1 p-6">{children}</main>
    </div>
  );
}
