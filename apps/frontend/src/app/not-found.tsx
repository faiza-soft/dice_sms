import Link from 'next/link';
import { Logo } from '@/components/marketing/Logo';
import { ThemeToggle } from '@/components/ThemeToggle';

/**
 * Root 404 — outside every route group, so no SiteHeader/footer wraps it
 * (same situation as AuthShell — see that file's own ThemeToggle comment).
 * Deliberately minimal: no illustration, no decorative gradients — a
 * standard modern 404 layout (logo, code, short message, one action).
 */
export default function NotFound() {
  return (
    <section className="relative flex min-h-screen flex-col items-center justify-center bg-white px-6 py-24 text-center dark:bg-slate-950">
      <div className="absolute right-4 top-4">
        <ThemeToggle />
      </div>

      <Link href="/" className="inline-flex items-center gap-2.5 font-semibold text-slate-900 dark:text-white">
        <Logo size={32} />
        <span className="text-sm">DiceSMS</span>
      </Link>

      <p className="mt-10 text-sm font-semibold text-indigo-600 dark:text-indigo-400">404</p>
      <h1 className="mt-3 text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl dark:text-slate-100">Page not found</h1>
      <p className="mx-auto mt-2 max-w-sm text-slate-500 dark:text-slate-400">
        The page you&apos;re looking for doesn&apos;t exist or has been moved.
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
