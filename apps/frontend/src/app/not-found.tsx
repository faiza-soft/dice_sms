import Link from 'next/link';
import { Logo } from '@/components/marketing/Logo';

/**
 * Root 404 — outside every route group, so no SiteHeader/footer wraps it.
 * Deliberately minimal: no illustration, no decorative gradients — a
 * standard modern 404 layout (logo, code, short message, one action).
 */
export default function NotFound() {
  return (
    <section className="flex min-h-screen flex-col items-center justify-center bg-white px-6 py-24 text-center">
      <Link href="/" className="inline-flex items-center gap-2.5 font-semibold text-slate-900">
        <Logo size={32} />
        <span className="text-sm">DiceSMS</span>
      </Link>

      <p className="mt-10 text-sm font-semibold text-indigo-600">404</p>
      <h1 className="mt-3 text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl">Page not found</h1>
      <p className="mx-auto mt-2 max-w-sm text-slate-500">
        The page you're looking for doesn't exist or has been moved.
      </p>

      <Link
        href="/"
        className="mt-8 inline-block rounded-lg bg-indigo-600 px-6 py-3 text-sm font-medium text-white shadow-sm hover:bg-indigo-500"
      >
        Back to home
      </Link>
    </section>
  );
}
