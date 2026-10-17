import { SiteHeader } from '@/components/marketing/SiteHeader';
import { SiteFooter } from '@/components/marketing/SiteFooter';
import { FloatingTelegramButton } from '@/components/FloatingTelegramButton';
import { TawkToWidget } from '@/components/TawkToWidget';

/** Marketing chrome for the landing page + auth pages — no session required. Dark theme throughout (home gets a light-mode header/body; see SiteHeader/SiteFooter's isHome branch). */
export default function PublicLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex min-h-screen flex-col bg-slate-950 text-slate-100">
      <SiteHeader />
      <main className="flex-1">{children}</main>
      <SiteFooter />
      <FloatingTelegramButton />
      <TawkToWidget />
    </div>
  );
}
