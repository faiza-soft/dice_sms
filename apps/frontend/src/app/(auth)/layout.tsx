/**
 * Auth chrome — deliberately separate from (public)/layout.tsx, which wraps
 * every marketing page in SiteHeader + footer. Login/signup are a full-bleed
 * split-screen page (see AuthShell) with no site navigation around them.
 * Tawk.to live chat (someone stuck on login/signup benefits from live help
 * too) is mounted once in the root layout now, not here — see its own
 * comment on why.
 */
export default function AuthLayout({ children }: { children: React.ReactNode }) {
  return <div className="min-h-screen bg-slate-950">{children}</div>;
}
