import Link from 'next/link';
import { Logo } from './Logo';
import { MessageSquareIcon } from '../icons';

/** One footer, every page — matches the reference image's structure (contact button up top, 3 link columns, bottom legal bar). */
export function SiteFooter() {
  return (
    <footer className="border-t border-white/10 bg-slate-950 px-4 py-12 text-slate-400 sm:px-6">
      <div className="mx-auto max-w-7xl">
        <div className="grid gap-8 sm:grid-cols-2 md:grid-cols-4">
          <div>
            <Link href="/" className="flex items-center gap-2.5 font-semibold text-white">
              <Logo size={36} />
              <span className="text-lg">DiceSMS</span>
            </Link>
            <p className="mt-3 text-sm text-slate-400">Rent a number. Get the code. Pay only if it arrives.</p>
            <Link
              href="/contact"
              className="mt-4 inline-flex items-center gap-2 rounded-full border border-white/10 bg-white/5 px-3.5 py-2 text-sm font-medium text-slate-200 hover:bg-white/10"
            >
              <MessageSquareIcon width={15} height={15} /> Contact Support
            </Link>
          </div>
          <div>
            <p className="mb-2 text-xs uppercase tracking-wide text-slate-500">Product</p>
            <div className="space-y-2 text-sm text-slate-400">
              <Link href="/pricing" className="block hover:text-white">Services</Link>
              <Link href="/api" className="block hover:text-white">API</Link>
              <Link href="/signup" className="block hover:text-white">Create Account</Link>
            </div>
          </div>
          <div>
            <p className="mb-2 text-xs uppercase tracking-wide text-slate-500">Company</p>
            <div className="space-y-2 text-sm text-slate-400">
              <Link href="/blog" className="block hover:text-white">Blog</Link>
              <Link href="/contact" className="block hover:text-white">Contact Us</Link>
              <Link href="/faq" className="block hover:text-white">FAQs</Link>
              <Link href="/login" className="block hover:text-white">Login</Link>
            </div>
          </div>
          <div>
            <p className="mb-2 text-xs uppercase tracking-wide text-slate-500">Legal</p>
            <div className="space-y-2 text-sm text-slate-400">
              <Link href="/terms" className="block hover:text-white">Terms &amp; Conditions</Link>
              <Link href="/privacy-policy" className="block hover:text-white">Privacy Policy</Link>
              {/* Real anchor into Terms' actual refund clause — there's no separate Refund Policy page, so this
                  links to the genuine section rather than a page that doesn't exist. */}
              <Link href="/terms#5-purchases-cancellation-refunds" className="block hover:text-white">Refund Policy</Link>
            </div>
          </div>
        </div>
        <div className="mt-10 flex flex-col gap-2 border-t border-white/10 pt-6 text-xs text-slate-500 sm:flex-row sm:items-center sm:justify-between">
          <p>© {new Date().getFullYear()} DiceSMS. All rights reserved.</p>
          <div className="flex gap-4">
            <Link href="/terms" className="hover:text-white">Terms</Link>
            <Link href="/privacy-policy" className="hover:text-white">Privacy</Link>
            <Link href="/terms#5-purchases-cancellation-refunds" className="hover:text-white">Refund</Link>
          </div>
        </div>
      </div>
    </footer>
  );
}
