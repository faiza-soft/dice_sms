import { RoleGuard } from '@/components/RoleGuard';
import { Sidebar } from '@/components/Sidebar';
import { TopBar } from '@/components/TopBar';
import { FloatingTelegramButton } from '@/components/FloatingTelegramButton';
import { TawkToWidget } from '@/components/TawkToWidget';

/**
 * Chrome for any logged-in user. Access to everything under this group is
 * already enforced by src/proxy.ts before this layout ever renders — the
 * RoleGuard here is a client-side safety net (see its own comment), not the
 * primary auth boundary.
 */
export default function ClientLayout({ children }: { children: React.ReactNode }) {
  return (
    <RoleGuard area="client">
      <div className="flex h-screen overflow-hidden bg-slate-50 text-slate-900 dark:bg-slate-950 dark:text-slate-100">
        <Sidebar />
        <div className="flex min-w-0 flex-1 flex-col">
          <TopBar />
          <main className="flex-1 overflow-y-auto p-4 sm:p-6">{children}</main>
        </div>
      </div>
      <FloatingTelegramButton />
      <TawkToWidget />
    </RoleGuard>
  );
}
