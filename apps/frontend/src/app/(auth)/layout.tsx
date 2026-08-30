/**
 * Auth chrome — deliberately separate from (public)/layout.tsx, which wraps
 * every marketing page in SiteHeader + footer. Login/signup are a full-bleed
 * split-screen page (see AuthShell) with no site navigation around them.
 */
export default function AuthLayout({ children }: { children: React.ReactNode }) {
  return <div className="min-h-screen bg-slate-950">{children}</div>;
}
