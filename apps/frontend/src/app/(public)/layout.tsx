import Link from 'next/link';

/** Marketing chrome for the landing page + auth pages — no session required. */
export default function PublicLayout({ children }: { children: React.ReactNode }) {
  return (
    <>
      <header className="border-b border-white/10 px-6 py-4 flex items-center justify-between">
        <Link href="/" className="font-semibold tracking-tight">odoSMS</Link>
        <nav className="flex gap-4 text-sm">
          <Link href="/pricing">Pricing</Link>
          <Link href="/login">Log in</Link>
          <Link href="/signup">Sign up</Link>
        </nav>
      </header>
      <main className="flex-1">{children}</main>
    </>
  );
}
