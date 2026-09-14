import Link from 'next/link';
import { Logo } from '@/components/marketing/Logo';
import { MagneticButton } from '@/components/marketing/MagneticButton';
import { Reveal } from '@/components/Reveal';
import { SITE_IMAGES } from '@/lib/siteImages';

/**
 * Root 404 — outside every route group, so no SiteHeader/footer wraps it
 * (same reasoning as AuthLayout). Reuses the same decorative language as
 * PageHeader/AuthShell (dot-grid + blurred gradient orbs, cyan-to-violet
 * text gradient) instead of introducing a new visual pattern for one page.
 * "Wrong number" plays on this being a phone-number rental service.
 */
export default function NotFound() {
  return (
    <section className="relative isolate flex min-h-screen flex-col items-center justify-center overflow-hidden bg-slate-950 px-6 py-24 text-center">
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -top-24 left-1/2 -z-10 h-[28rem] w-[42rem] -translate-x-1/2 rounded-full bg-gradient-to-br from-cyan-500/20 via-violet-500/20 to-fuchsia-500/10 blur-3xl"
      />
      <div
        aria-hidden="true"
        className="bg-dot-grid pointer-events-none absolute inset-0 -z-10 text-white/[0.07] [mask-image:radial-gradient(ellipse_50%_45%_at_50%_35%,black,transparent)]"
      />

      <Reveal variant="scale">
        <Link href="/" className="inline-flex items-center gap-2.5 font-semibold text-white">
          <Logo size={32} />
          <span className="text-sm">DiceSMS</span>
        </Link>

        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={SITE_IMAGES.notFoundIllustration}
          alt=""
          aria-hidden="true"
          className="mx-auto mt-8 w-full max-w-md rounded-2xl border border-white/10 object-cover shadow-2xl shadow-black/40"
        />

        <h1 className="mt-8 bg-gradient-to-r from-cyan-400 to-violet-400 bg-clip-text text-7xl font-bold tracking-tight text-transparent sm:text-8xl">
          404
        </h1>
        <h2 className="mt-3 text-2xl font-semibold text-white sm:text-3xl">This number isn&apos;t in service.</h2>
        <p className="mx-auto mt-3 max-w-sm text-slate-400">
          The page you dialed doesn&apos;t exist, moved, or never got assigned in the first place.
        </p>

        <div className="mt-9 flex flex-wrap items-center justify-center gap-4">
          <MagneticButton
            href="/"
            className="inline-block rounded-lg bg-gradient-to-r from-cyan-500 to-violet-600 px-7 py-3.5 font-medium text-white shadow-lg shadow-cyan-500/20 hover:shadow-cyan-500/30"
          >
            Back to home
          </MagneticButton>
          <Link
            href="/contact"
            className="rounded-lg border border-white/10 bg-white/5 px-7 py-3.5 font-medium text-slate-300 hover:bg-white/10"
          >
            Contact support
          </Link>
        </div>
      </Reveal>
    </section>
  );
}
