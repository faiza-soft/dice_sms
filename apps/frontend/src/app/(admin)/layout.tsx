import { RoleGuard } from '@/components/RoleGuard';
import { AdminSidebar } from '@/components/admin/AdminSidebar';
import { AdminTopBar } from '@/components/admin/AdminTopBar';

/**
 * Admin chrome. src/proxy.ts already rejects any request under /admin/*
 * whose JWT role claim isn't 'admin' — the RoleGuard here is a client-side
 * safety net (see its own comment), not the primary auth boundary.
 */
export default function AdminLayout({ children }: { children: React.ReactNode }) {
  return (
    <RoleGuard area="admin">
      <div className="flex h-screen overflow-hidden bg-slate-50 text-slate-900 dark:bg-slate-950 dark:text-slate-100">
        <AdminSidebar />
        <div className="flex min-w-0 flex-1 flex-col">
          <AdminTopBar />
          <main className="min-w-0 flex-1 overflow-y-auto p-4 sm:p-6">{children}</main>
        </div>
      </div>
    </RoleGuard>
  );
}
