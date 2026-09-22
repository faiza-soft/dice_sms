import Link from 'next/link';
import { Logo } from './marketing/Logo';
import { ShieldIcon, LayersIcon, WalletIcon } from './icons';
import { SITE_IMAGES } from '@/lib/siteImages';
import { ThemeToggle } from './ThemeToggle';

const TRUST_CARDS = [
  { icon: ShieldIcon, title: 'No Code, No Charge', body: 'Balance is only ever debited the instant a real verification code lands.' },
  { icon: LayersIcon, title: 'Multi-Provider Failover', body: 'If one provider runs out of numbers, the next one covers it automatically.' },
  { icon: WalletIcon, title: 'Crypto-First Deposits', body: 'Top up with USDT or BTC and start renting a number in minutes.' },
];

/**
 * Split-panel auth shell — lives in the (auth) route group, deliberately
 * outside (public)/layout.tsx's SiteHeader + footer (see AuthLayout). Every
 * number/status shown here is real: statusOk and serviceCountLabel are
 * computed server-side by the page (same health check as /status, same
 * /services count as the homepage) rather than hardcoded.
 */
export function AuthShell({
  mode,
  title,
  subtitle,
  statusOk,
  serviceCountLabel,
  children,
}: {
  mode: 'login' | 'signup';
  title: string;
  subtitle: string;
  statusOk: boolean;
  serviceCountLabel: string;
  children: React.ReactNode;
}) {
  return (
    <div className="flex min-h-screen items-center justify-center bg-slate-100 p-4 dark:bg-slate-950 sm:p-8">
      <div className="relative flex w-full max-w-6xl overflow-hidden rounded-3xl border border-slate-200 shadow-2xl shadow-black/10 dark:border-white/10 dark:shadow-black/40">
      {/* Sits above both panels regardless of viewport width — the left
          brand panel is hidden below lg, so anchoring to this shared outer
          card (not either panel) keeps it visible on every screen size. */}
      <div className="absolute right-4 top-4 z-20">
        <ThemeToggle />
      </div>
      {/* ================= LEFT: brand panel =================
          Deliberately permanently dark in both themes — a photographic,
          heavily-branded showcase panel, same treatment as PageHeader's
          image-backed hero band (see that file's comment). Only the RIGHT
          form panel below responds to the toggle. */}
      <div className="relative hidden w-[420px] shrink-0 flex-col overflow-hidden bg-slate-950 p-10 lg:flex xl:w-[460px]">
        <div
          aria-hidden="true"
          className="absolute inset-0 -z-10 bg-cover bg-center opacity-40"
          style={{ backgroundImage: `url(${SITE_IMAGES.authPanel})` }}
        />
        <div aria-hidden="true" className="absolute inset-0 -z-10 bg-slate-950/60" />
        <div
          aria-hidden="true"
          className="animate-aurora pointer-events-none absolute -left-40 -top-40 -z-0 h-[26rem] w-[26rem] rounded-full bg-gradient-to-br from-cyan-500/25 via-violet-500/20 to-cyan-400/10 blur-3xl"
        />
        <div
          aria-hidden="true"
          className="bg-dot-grid pointer-events-none absolute inset-0 -z-0 text-slate-700/30 [mask-image:radial-gradient(ellipse_70%_60%_at_0%_0%,black,transparent)]"
        />

        <Link href="/" className="relative z-10 flex items-center gap-2.5 font-semibold text-white">
          <Logo size={36} />
          <div>
            <span className="block text-lg font-bold uppercase leading-tight tracking-wide">Dice SMS</span>
            <span className="block text-[14px] font-normal leading-tight tracking-[2px] text-slate-500">Virtual Number Hub</span>
          </div>
        </Link>

        <div className="relative z-10 mt-12">
          <h1 className="text-3xl font-bold leading-[1.15] tracking-tight text-white">
            Verify Any Account.
            <br />
            <span className="bg-gradient-to-r from-cyan-400 to-violet-400 bg-clip-text text-transparent">
              Instantly Get The Code.
            </span>
          </h1>
          <p className="mt-4 text-sm text-slate-400">
            Disposable phone numbers for WhatsApp, Telegram, Google, banks, and hundreds more platforms — pay only if
            the code actually arrives.
          </p>
        </div>

        <div className="relative z-10 mt-10 flex flex-col gap-3">
          {TRUST_CARDS.map((c) => (
            <div key={c.title} className="flex items-start gap-3 rounded-2xl border border-white/10 bg-white/5 p-4">
              <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-cyan-400/10 text-cyan-400">
                <c.icon width={18} height={18} />
              </span>
              <div>
                <p className="text-sm font-medium text-white">{c.title}</p>
                <p className="mt-0.5 text-xs text-slate-500">{c.body}</p>
              </div>
            </div>
          ))}
        </div>

        <div className="relative z-10 mt-auto flex items-center justify-between border-t border-white/10 pt-5 text-xs">
          <span className="flex items-center gap-2">
            <span className={`h-2 w-2 rounded-full ${statusOk ? 'bg-emerald-400' : 'bg-amber-400'}`} />
            <span className={statusOk ? 'text-emerald-300' : 'text-amber-300'}>
              {statusOk ? 'All systems operational' : 'Degraded — retry shortly'}
            </span>
          </span>
          <Link href="/pricing" className="font-medium text-slate-500 hover:text-slate-300">
            {serviceCountLabel}
          </Link>
        </div>
      </div>

      {/* ================= RIGHT: form panel ================= */}
      <div className="flex flex-1 items-center justify-center border-l border-slate-200 bg-white px-6 py-14 dark:border-white/10 dark:bg-slate-900">
        <div className="w-full max-w-sm">
          {/* Below lg the brand panel above is hidden entirely, so this is
              the only way back to the marketing site on mobile/tablet. */}
          <Link href="/" className="mb-6 flex items-center gap-2.5 font-semibold text-slate-900 lg:hidden dark:text-white">
            <Logo size={28} />
            <span className="text-sm font-bold uppercase tracking-wide">Dice SMS</span>
          </Link>

          <h2 className="text-2xl font-bold text-slate-900 dark:text-white">{title}</h2>
          <p className="mt-1.5 text-sm text-slate-500 dark:text-slate-400">{subtitle}</p>

          <div className="mt-6 flex items-center gap-1 rounded-xl border border-slate-200 bg-slate-100 p-1 dark:border-white/10 dark:bg-white/5">
            <Link
              href="/login"
              className={`flex-1 rounded-lg py-2 text-center text-sm font-medium transition-colors ${
                mode === 'login'
                  ? 'bg-gradient-to-r from-cyan-500 to-violet-600 text-white shadow-sm'
                  : 'text-slate-500 hover:text-slate-700 dark:text-slate-400 dark:hover:text-slate-200'
              }`}
            >
              Sign In
            </Link>
            <Link
              href="/signup"
              className={`flex-1 rounded-lg py-2 text-center text-sm font-medium transition-colors ${
                mode === 'signup'
                  ? 'bg-gradient-to-r from-cyan-500 to-violet-600 text-white shadow-sm'
                  : 'text-slate-500 hover:text-slate-700 dark:text-slate-400 dark:hover:text-slate-200'
              }`}
            >
              Create Account
            </Link>
          </div>

          <div className="mt-6">{children}</div>
        </div>
      </div>
      </div>
    </div>
  );
}
