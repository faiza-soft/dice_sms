import Link from 'next/link';
import { SiteHeader } from '@/components/marketing/SiteHeader';
import { Logo } from '@/components/marketing/Logo';

/** Marketing chrome for the landing page + auth pages — no session required. Dark theme throughout. */
export default function PublicLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex min-h-screen flex-col bg-slate-950 text-slate-100">
      <SiteHeader />
      <main className="flex-1">{children}</main>
      <footer className="border-t border-white/10 bg-slate-950 px-4 py-12 text-slate-400 sm:px-6">
        <div className="mx-auto max-w-5xl">
          <div className="grid gap-8 sm:grid-cols-2 md:grid-cols-4">
            <div>
              <Link href="/" className="flex items-center gap-2.5 font-semibold text-white">
                <Logo size={36} />
                <span className="text-lg">DiceSMS</span>
              </Link>
              <p className="mt-3 text-sm text-slate-400">Rent a number. Get the code. Pay only if it arrives.</p>
            </div>
            <div>
              <p className="mb-2 text-xs uppercase tracking-wide text-slate-500">Company</p>
              <div className="space-y-2 text-sm text-slate-400">
                <Link href="/about" className="block hover:text-white">About</Link>
                <Link href="/contact" className="block hover:text-white">Contact</Link>
                <Link href="/privacy-policy" className="block hover:text-white">Privacy Policy</Link>
                <Link href="/terms" className="block hover:text-white">Terms &amp; Conditions</Link>
              </div>
            </div>
            <div>
              <p className="mb-2 text-xs uppercase tracking-wide text-slate-500">Product</p>
              <div className="space-y-2 text-sm text-slate-400">
                <Link href="/features" className="block hover:text-white">Features</Link>
                <Link href="/pricing" className="block hover:text-white">Pricing</Link>
                <Link href="/api" className="block hover:text-white">API</Link>
                <Link href="/blog" className="block hover:text-white">Blog</Link>
                <Link href="/status" className="block hover:text-white">Status</Link>
              </div>
            </div>
            <div>
              <p className="mb-2 text-xs uppercase tracking-wide text-slate-500">Support</p>
              <div className="space-y-2 text-sm text-slate-400">
                <Link href="/faq" className="block hover:text-white">FAQ</Link>
                <Link href="/contact" className="block hover:text-white">Contact Us</Link>
                <Link href="/suggest-service" className="block hover:text-white">Suggest a Service</Link>
              </div>
            </div>
          </div>
          <div className="mt-10 border-t border-white/10 pt-6 text-xs text-slate-500">
            © {new Date().getFullYear()} DiceSMS. All rights reserved.
          </div>
        </div>
      </footer>
    </div>
  );
}
