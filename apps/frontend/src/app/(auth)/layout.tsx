import { TawkToWidget } from '@/components/TawkToWidget';

/**
 * Auth chrome — deliberately separate from (public)/layout.tsx, which wraps
 * every marketing page in SiteHeader + footer. Login/signup are a full-bleed
 * split-screen page (see AuthShell) with no site navigation around them.
 * Tawk.to live chat is still shown here (not FloatingTelegramButton, kept
 * minimal) — someone stuck on login/signup benefits from live help too.
 */
export default function AuthLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="min-h-screen bg-slate-950">
      {children}
      <TawkToWidget />
    </div>
  );
}
