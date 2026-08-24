import Link from 'next/link';

/** Marketing chrome for the landing page + auth pages — no session required. */
export default function PublicLayout({ children }: { children: React.ReactNode }) {
  return (
    <>
      <header className="border-b border-white/10 px-6 py-4 flex items-center justify-between">
        <Link href="/" className="font-semibold tracking-tight">odoSMS</Link>
        <nav className="flex items-center gap-4 text-sm">
          <Link href="/features">Features</Link>
          <Link href="/pricing">Pricing</Link>
          <Link href="/api">API</Link>
          <Link href="/login">Log in</Link>
          <Link href="/signup" className="rounded bg-white text-black px-3 py-1.5 font-medium">
            Sign up
          </Link>
        </nav>
      </header>
      <main className="flex-1">{children}</main>
      <footer className="border-t border-white/10 px-6 py-8 text-sm text-white/60 grid grid-cols-3 gap-6 max-w-4xl mx-auto w-full">
        <div>
          <p className="text-white/40 uppercase text-xs mb-2">Company</p>
          <Link href="/about" className="block">About</Link>
          <Link href="/contact" className="block">Contact</Link>
          <Link href="/privacy-policy" className="block">Privacy Policy</Link>
          <Link href="/terms" className="block">Terms &amp; Conditions</Link>
        </div>
        <div>
          <p className="text-white/40 uppercase text-xs mb-2">Product</p>
          <Link href="/features" className="block">Features</Link>
          <Link href="/pricing" className="block">Pricing</Link>
          <Link href="/api" className="block">API</Link>
          <Link href="/status" className="block">Status</Link>
        </div>
        <div>
          <p className="text-white/40 uppercase text-xs mb-2">Support</p>
          <Link href="/faq" className="block">FAQ</Link>
          <Link href="/contact" className="block">Contact Us</Link>
        </div>
      </footer>
    </>
  );
}
