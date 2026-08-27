import { Sidebar } from '@/components/Sidebar';
import { TopBar } from '@/components/TopBar';

/**
 * Chrome for any logged-in user. Access to everything under this group is
 * already enforced by src/proxy.ts before this layout ever renders —
 * this file only needs to worry about presentation, not auth.
 */
export default function ClientLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex h-screen overflow-hidden bg-slate-50 text-slate-900">
      <Sidebar />
      <div className="flex min-w-0 flex-1 flex-col">
        <TopBar />
        <main className="flex-1 overflow-y-auto p-6">{children}</main>
      </div>
    </div>
  );
}
