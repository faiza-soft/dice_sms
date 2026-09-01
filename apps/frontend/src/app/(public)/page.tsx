import Link from 'next/link';
import { Reveal } from '@/components/Reveal';
import { LiveInboxDemo } from '@/components/marketing/LiveInboxDemo';
import { MagneticButton } from '@/components/marketing/MagneticButton';
import { FaqAccordion } from '@/components/marketing/FaqAccordion';
import { CodeSnippet } from '@/components/marketing/CodeSnippet';
import { ScrollParallax } from '@/components/marketing/ScrollParallax';
import { SectionDivider } from '@/components/marketing/SectionDivider';
import { ServiceAvatar } from '@/components/marketing/ServiceAvatar';
import { HomePricingGrid } from '@/components/marketing/HomePricingGrid';
import {
  CheckIcon,
  CodeIcon,
  HistoryIcon,
  LayersIcon,
  LockIcon,
  MessageSquareIcon,
  PhoneIcon,
  SearchIcon,
  ShieldIcon,
  WalletIcon,
} from '@/components/icons';
import { formatPrice } from '@/lib/format';

interface ServiceOption {
  code: string;
  name: string;
  priceCents: number;
}

interface FeatureOption {
  id: string;
}

const CORE_API_URL = process.env.CORE_API_URL ?? 'http://backend:3000';

const CHECKLIST = ['Pay only on success', 'No subscription required', 'Instant dashboard delivery', 'Crypto-first deposits'];

const HOW_IT_WORKS = [
  { step: '01', title: 'Search a service', body: 'Pick from a growing catalog — WhatsApp, Telegram, banks, delivery apps, and more.', icon: PhoneIcon },
  { step: '02', title: 'Rent a number', body: 'Instant assignment, real phone number, no signup friction on the provider side.', icon: LayersIcon },
  { step: '03', title: 'Get the code live', body: 'Your dashboard updates the moment an SMS code arrives — no manual refreshing.', icon: MessageSquareIcon },
  { step: '04', title: 'Pay only on success', body: 'Balance is debited only if a code is actually received. No code, no charge.', icon: ShieldIcon },
];

const FEATURES = [
  { title: 'No code, no charge', body: 'The whole trust model in one rule — your balance is only ever debited the instant a real verification code lands. Nothing arrives, nothing is charged, automatically, every time.', icon: ShieldIcon, featured: true },
  { title: 'Short & long-term rentals', body: 'A quick 7-minute rental for one-time signups, or keep a number alive for repeated codes.', icon: HistoryIcon, featured: false },
  { title: 'Crypto-first wallet', body: 'Fast deposits, peer-to-peer transfers, full payment history with invoices.', icon: WalletIcon, featured: false },
  { title: 'sms-activate-compatible API', body: 'Existing automation scripts work against DiceSMS with zero code changes.', icon: CodeIcon, featured: false },
];

const FAQ_PREVIEW = [
  { q: 'Do I get charged if I don’t receive a code?', a: 'No — credits are only used if you receive the SMS code. If the rental expires with nothing delivered, your balance is untouched.' },
  { q: 'Can I use my own automation scripts?', a: 'Yes, the public API mirrors the sms-activate contract, so existing bots and scripts work with zero code changes.' },
  { q: 'How do I add funds?', a: 'Deposits are crypto-first — generate an address from the Wallet page after signing up and top up in a couple of minutes.' },
];

const API_SNIPPET = [
  '# Rent a number for Telegram, then poll for the code',
  'curl "https://api.dicesms.com/stubs/handler_api.php \\',
  '  ?api_key=YOUR_KEY&action=getNumber&service=tg"',
  '# → ACCESS_NUMBER:8241109:12025550148',
  '',
  'curl "https://api.dicesms.com/stubs/handler_api.php \\',
  '  ?api_key=YOUR_KEY&action=getStatus&id=8241109"',
  '# → STATUS_OK:482913',
];

export default async function LandingPage() {
  const [servicesRes, featuresRes] = await Promise.all([
    fetch(`${CORE_API_URL}/services`, { cache: 'no-store' }).catch(() => null),
    fetch(`${CORE_API_URL}/features`, { cache: 'no-store' }).catch(() => null),
  ]);
  const allServices: ServiceOption[] = servicesRes?.ok ? await servicesRes.json() : [];
  const allFeatures: FeatureOption[] = featuresRes?.ok ? await featuresRes.json() : [];
  const services = allServices.slice(0, 10);
  const serviceCountLabel = allServices.length > 0 ? `${allServices.length}+ services` : 'A growing service catalog';
  const cheapest = allServices.length > 0 ? Math.min(...allServices.map((s) => s.priceCents)) : null;

  return (
    <div className="bg-slate-950 text-slate-100">
      {/* ================= HERO ================= */}
      <section className="relative overflow-hidden px-6 pb-24 pt-20 sm:pt-28">
        <ScrollParallax strength={80} className="pointer-events-none absolute inset-0 -z-10">
          <div
            aria-hidden="true"
            className="animate-aurora absolute -top-32 left-1/2 h-[36rem] w-[56rem] -translate-x-1/2 rounded-full bg-gradient-to-br from-cyan-500/30 via-violet-500/25 to-cyan-400/15 blur-3xl"
          />
        </ScrollParallax>
        <div
          aria-hidden="true"
          className="bg-dot-grid absolute inset-0 -z-10 text-slate-700/40 [mask-image:radial-gradient(ellipse_60%_50%_at_50%_0%,black,transparent)]"
        />
        <span
          aria-hidden="true"
          className="pointer-events-none absolute left-3 top-1/2 hidden -translate-y-1/2 -rotate-90 select-none whitespace-nowrap text-[11px] font-semibold uppercase tracking-[0.3em] text-slate-700 xl:block"
        >
          Virtual Number Hub
        </span>

        <div className="mx-auto grid max-w-6xl items-center gap-16 lg:grid-cols-[1.15fr_1fr]">
          <div className="text-center lg:text-left">
            <Reveal>
              <span className="inline-flex items-center gap-2 rounded-full border border-cyan-400/20 bg-cyan-400/10 px-3 py-1 text-xs font-medium text-cyan-300">
                <span className="h-1.5 w-1.5 rounded-full bg-cyan-400" /> {serviceCountLabel}
                {cheapest !== null && ` · from ${formatPrice(cheapest)}`}
              </span>
            </Reveal>
            <Reveal delayMs={80}>
              <h1 className="mt-6 text-5xl font-bold leading-[0.98] tracking-tight text-white sm:text-7xl lg:text-8xl">
                Rent a
                <br />
                number.
                <br />
                <span className="bg-gradient-to-r from-cyan-400 to-violet-400 bg-clip-text text-transparent">
                  Get the code.
                </span>
              </h1>
            </Reveal>
            <Reveal delayMs={160}>
              <p className="mx-auto mt-6 max-w-md text-lg text-slate-400 lg:mx-0">
                Pay only if it arrives. DiceSMS gives you a disposable phone number for any signup — WhatsApp,
                Telegram, banks, hundreds more. No SMS, no charge. That&apos;s the whole deal.
              </p>
            </Reveal>

            <Reveal delayMs={220}>
              <form
                action="/pricing"
                method="GET"
                className="mx-auto mt-8 flex max-w-md items-center gap-2 lg:mx-0"
              >
                <div className="relative flex-1">
                  <SearchIcon
                    className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-500"
                    width={17}
                    height={17}
                  />
                  <input
                    type="text"
                    name="q"
                    placeholder="Search any service (e.g. WhatsApp, Google)"
                    className="w-full rounded-lg border border-white/15 bg-white/5 py-3 pl-10 pr-3 text-sm text-slate-100 placeholder:text-slate-500 backdrop-blur-sm focus:outline-none focus:ring-2 focus:ring-cyan-400/40"
                  />
                </div>
                <button
                  type="submit"
                  className="shrink-0 rounded-lg bg-gradient-to-r from-cyan-500 to-violet-600 px-5 py-3 text-sm font-medium text-white shadow-lg shadow-cyan-500/20 hover:shadow-cyan-500/30"
                >
                  Find
                </button>
              </form>
            </Reveal>

            <Reveal delayMs={260}>
              <div className="mt-7 flex flex-wrap justify-center gap-4 lg:justify-start">
                <MagneticButton
                  href="/signup"
                  className="inline-block rounded-lg bg-gradient-to-r from-cyan-500 to-violet-600 px-7 py-3.5 font-medium text-white shadow-lg shadow-cyan-500/25 hover:shadow-xl hover:shadow-cyan-500/30 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400/50"
                >
                  Get a Number Now
                </MagneticButton>
                <Link
                  href="/pricing"
                  className="rounded-lg border border-white/15 bg-white/5 px-7 py-3.5 font-medium text-slate-200 backdrop-blur-sm transition-colors hover:bg-white/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400/30"
                >
                  See Supported Services
                </Link>
              </div>
            </Reveal>

            <Reveal delayMs={320}>
              <div className="mx-auto mt-10 grid max-w-md grid-cols-1 gap-x-6 gap-y-2.5 sm:grid-cols-2 lg:mx-0">
                {CHECKLIST.map((label) => (
                  <span key={label} className="flex items-center gap-2 text-sm text-slate-400">
                    <CheckIcon width={15} height={15} className="shrink-0 text-emerald-400" /> {label}
                  </span>
                ))}
              </div>
            </Reveal>
          </div>

          <Reveal delayMs={200} variant="scale" className="lg:pl-4">
            <LiveInboxDemo services={services} />
          </Reveal>
        </div>
      </section>

      <SectionDivider fill="#0f172a" />

      {/* ================= POPULAR SERVICES (icon strip) ================= */}
      {services.length > 0 && (
        <section className="bg-slate-900 px-6 py-20">
          <div className="mx-auto max-w-4xl text-center">
            <Reveal>
              <span className="text-xs font-semibold uppercase tracking-wider text-cyan-400">Catalog</span>
              <h2 className="mt-3 text-3xl font-semibold leading-tight text-white sm:text-4xl">
                A number for whatever you&apos;re signing up for.
              </h2>
            </Reveal>
            <div className="mt-10 flex flex-wrap items-center justify-center gap-3">
              {services.map((s, i) => (
                <Reveal key={s.code} delayMs={i * 50} variant="scale">
                  <span className="flex items-center gap-2.5 rounded-full border border-white/10 bg-white/5 py-2 pl-2.5 pr-4 shadow-sm transition-all hover:-translate-y-0.5 hover:border-cyan-400/30 hover:bg-white/10">
                    <ServiceAvatar name={s.name} code={s.code} size={26} />
                    <span className="text-sm font-medium text-slate-200">{s.name}</span>
                  </span>
                </Reveal>
              ))}
              {allServices.length > services.length && (
                <Reveal delayMs={services.length * 50} variant="scale">
                  <Link
                    href="/pricing"
                    className="flex items-center gap-1.5 rounded-full border border-dashed border-white/15 px-4 py-2.5 text-sm font-medium text-slate-400 hover:border-cyan-400/40 hover:text-cyan-300"
                  >
                    +{allServices.length - services.length} more →
                  </Link>
                </Reveal>
              )}
            </div>
          </div>
        </section>
      )}

      {/* ================= FLEXIBLE PRICING ================= */}
      {allServices.length > 0 && (
        <section className="bg-slate-900 px-6 py-20">
          <div className="mx-auto max-w-4xl text-center">
            <Reveal>
              <span className="text-xs font-semibold uppercase tracking-wider text-cyan-400">Pricing</span>
              <h2 className="mt-3 text-3xl font-semibold leading-tight text-white sm:text-4xl">
                Flexible pricing for your needs.
              </h2>
              <p className="mt-3 text-slate-400">Real per-service prices — no subscriptions, no hidden fees.</p>
            </Reveal>
          </div>
          <Reveal delayMs={100} className="mt-12">
            <HomePricingGrid services={allServices} />
          </Reveal>
        </section>
      )}

      {/* ================= HOW IT WORKS ================= */}
      <section className="px-6 py-28">
        <div className="mx-auto max-w-5xl">
          <Reveal>
            <span className="text-xs font-semibold uppercase tracking-wider text-cyan-400">Process</span>
            <h2 className="mt-3 max-w-md text-3xl font-semibold leading-tight text-white sm:text-4xl">
              How it works — four steps, no risk at any of them.
            </h2>
          </Reveal>
          <div className="relative mt-16 grid gap-x-6 gap-y-10 sm:grid-cols-2 lg:grid-cols-4">
            <div aria-hidden="true" className="absolute left-0 right-0 top-9 hidden h-px bg-white/10 lg:block" />
            {HOW_IT_WORKS.map((s, i) => (
              <Reveal key={s.step} delayMs={i * 100} className={i % 2 === 1 ? 'lg:mt-14' : ''}>
                <div className="relative overflow-hidden rounded-2xl border border-white/10 bg-white/5 p-5 shadow-sm transition-shadow hover:shadow-lg hover:shadow-cyan-500/5">
                  <span
                    aria-hidden="true"
                    className="pointer-events-none absolute -right-2 -top-6 select-none text-7xl font-bold text-white/5"
                  >
                    {s.step}
                  </span>
                  {i === 1 && (
                    <span
                      aria-hidden="true"
                      className="pointer-events-none absolute -bottom-3 -right-3 h-14 w-20 rotate-6 rounded-xl border border-cyan-400/20 bg-gradient-to-br from-cyan-500/10 to-transparent opacity-70"
                    />
                  )}
                  <span className="relative flex h-9 w-9 items-center justify-center rounded-full bg-gradient-to-br from-cyan-500 to-violet-600 text-sm font-semibold text-white">
                    {i + 1}
                  </span>
                  <s.icon className="relative mt-4 text-cyan-400" width={20} height={20} />
                  <h3 className="relative mt-3 font-medium text-white">{s.title}</h3>
                  <p className="relative mt-1 text-sm text-slate-400">{s.body}</p>
                </div>
              </Reveal>
            ))}
          </div>
        </div>
      </section>

      {/* ================= PROBLEM → SOLUTION ================= */}
      <section className="relative bg-slate-900 px-6 py-24">
        <div className="relative mx-auto grid max-w-5xl items-center gap-10 md:grid-cols-[1fr_auto_1fr]">
          <Reveal>
            <span className="text-xs font-semibold uppercase tracking-wider text-rose-400">The problem</span>
            <h2 className="mt-3 text-3xl font-semibold leading-tight text-white sm:text-4xl">
              Every signup wants your real number.
            </h2>
            <p className="mt-4 text-slate-400">
              Hand it over enough times and it ends up in spam lists, gets tied to accounts you don&apos;t control,
              or becomes a liability the moment you need to test, automate, or simply stay private.
            </p>
          </Reveal>

          <div aria-hidden="true" className="hidden select-none text-6xl font-bold text-slate-800 md:block">
            →
          </div>

          <Reveal delayMs={120}>
            <span className="text-xs font-semibold uppercase tracking-wider text-emerald-400">The fix</span>
            <h2 className="mt-3 text-3xl font-semibold leading-tight text-white sm:text-4xl">
              A disposable number that still gets the code.
            </h2>
            <p className="mt-4 text-slate-400">
              DiceSMS rents you a real, working number for exactly as long as you need it. The verification SMS
              lands in your dashboard in seconds — your real number never enters the picture.
            </p>
          </Reveal>
        </div>
      </section>

      {/* ================= FEATURE PILLARS (editorial split) ================= */}
      <section className="border-t border-white/5 bg-slate-900 px-6 py-28">
        <div className="mx-auto max-w-5xl">
          <Reveal>
            <span className="text-xs font-semibold uppercase tracking-wider text-cyan-400">Why DiceSMS</span>
            <h2 className="mt-3 max-w-md text-3xl font-semibold leading-tight text-white sm:text-4xl">
              Built for reliability.
            </h2>
          </Reveal>
          <div className="mt-14 grid gap-6 lg:grid-cols-5">
            {FEATURES.filter((f) => f.featured).map((f) => (
              <Reveal key={f.title} variant="scale" className="lg:col-span-3">
                <div className="flex h-full flex-col justify-center rounded-3xl border border-cyan-400/20 bg-gradient-to-br from-cyan-500/10 via-slate-900 to-violet-500/10 p-8 shadow-sm">
                  <span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-gradient-to-br from-cyan-500 to-violet-600 text-white">
                    <f.icon width={24} height={24} />
                  </span>
                  <h3 className="mt-5 text-2xl font-semibold text-white">{f.title}</h3>
                  <p className="mt-2 max-w-sm text-slate-300">{f.body}</p>
                </div>
              </Reveal>
            ))}
            <div className="flex flex-col gap-4 lg:col-span-2">
              {FEATURES.filter((f) => !f.featured).map((f, i) => (
                <Reveal key={f.title} delayMs={i * 80}>
                  <div className="flex gap-4 rounded-2xl border border-white/10 bg-white/5 p-5 shadow-sm">
                    <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-cyan-400/10 text-cyan-400">
                      <f.icon width={18} height={18} />
                    </span>
                    <div>
                      <h3 className="font-medium text-white">{f.title}</h3>
                      <p className="mt-1 text-sm text-slate-400">{f.body}</p>
                    </div>
                  </div>
                </Reveal>
              ))}
            </div>
          </div>
        </div>
      </section>

      {/* ================= WHY TRUST US (real numbers, no invented reviews) ================= */}
      <section className="px-6 py-28">
        <div className="mx-auto max-w-4xl text-center">
          <Reveal>
            <span className="text-xs font-semibold uppercase tracking-wider text-cyan-400">Why trust us</span>
            <h2 className="mt-3 text-3xl font-semibold leading-tight text-white sm:text-4xl">
              Nothing here is a promise you have to take on faith.
            </h2>
          </Reveal>
          <Reveal delayMs={80} className="mt-12">
            <div className="grid grid-cols-2 divide-x divide-y divide-white/10 overflow-hidden rounded-2xl border border-white/10 sm:grid-cols-4 sm:divide-y-0">
              {[
                { value: allServices.length > 0 ? `${allServices.length}+` : '—', label: 'Services supported' },
                { value: allFeatures.length > 0 ? String(allFeatures.length) : '—', label: 'Platform features' },
                { value: '5%', label: 'Referral commission' },
                { value: '0', label: 'Charge on a failed rental' },
              ].map((stat) => (
                <div key={stat.label} className="flex flex-col items-center justify-center gap-1 px-4 py-8">
                  <span className="bg-gradient-to-r from-cyan-400 to-violet-400 bg-clip-text text-3xl font-bold text-transparent sm:text-4xl">
                    {stat.value}
                  </span>
                  <span className="text-xs font-medium uppercase tracking-wide text-slate-500">{stat.label}</span>
                </div>
              ))}
            </div>
          </Reveal>
          <Reveal delayMs={140} className="mt-10 flex flex-wrap justify-center gap-x-12 gap-y-6">
            {[
              { icon: ShieldIcon, label: 'No code, no charge' },
              { icon: LayersIcon, label: 'Multi-provider failover' },
              { icon: LockIcon, label: 'Your real number stays private' },
              { icon: WalletIcon, label: 'Crypto-first deposits' },
            ].map((t) => (
              <div key={t.label} className="flex flex-col items-center gap-2">
                <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-cyan-400/10 text-cyan-400">
                  <t.icon width={18} height={18} />
                </span>
                <p className="max-w-[9rem] text-xs font-medium text-slate-400">{t.label}</p>
              </div>
            ))}
          </Reveal>
        </div>
      </section>

      {/* ================= DEVELOPER / API ================= */}
      <section className="relative overflow-hidden border-t border-white/5 bg-black px-6 py-28">
        <div
          aria-hidden="true"
          className="absolute -bottom-32 -left-32 -z-0 h-96 w-96 rounded-full bg-cyan-500/10 blur-3xl"
        />
        <div
          aria-hidden="true"
          className="absolute -top-24 -right-24 -z-0 h-80 w-80 rounded-full bg-violet-500/10 blur-3xl"
        />
        <div className="relative mx-auto grid max-w-5xl items-center gap-14 lg:grid-cols-2">
          <Reveal>
            <span className="text-xs font-semibold uppercase tracking-wider text-cyan-400">For developers</span>
            <h2 className="mt-3 text-3xl font-semibold leading-tight text-white sm:text-4xl">
              Building automation?
            </h2>
            <p className="mt-4 max-w-md text-slate-400">
              DiceSMS ships an sms-activate-compatible public API alongside a fully documented REST API. Point
              your existing scripts at it and they work without modification.
            </p>
            <Link
              href="/api"
              className="mt-6 inline-flex items-center gap-1.5 text-sm font-medium text-cyan-400 hover:text-cyan-300"
            >
              Read the API docs →
            </Link>
          </Reveal>
          <Reveal delayMs={120} className="relative">
            <div className="[transform:perspective(1000px)_rotateY(-4deg)_rotateX(2deg)]">
              <CodeSnippet lines={API_SNIPPET} />
            </div>
            <div
              aria-hidden="true"
              className="absolute -bottom-5 -right-5 hidden items-center gap-2 rounded-xl border border-emerald-400/30 bg-emerald-950/80 px-3.5 py-2.5 text-xs font-mono text-emerald-400 shadow-xl backdrop-blur-sm sm:flex"
            >
              <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" /> 200 OK · code delivered
            </div>
          </Reveal>
        </div>
      </section>

      {/* ================= FAQ ================= */}
      <section className="border-t border-white/5 bg-slate-900 px-6 py-28">
        <div className="mx-auto grid max-w-5xl gap-10 lg:grid-cols-[1fr_1.4fr]">
          <Reveal>
            <span className="text-xs font-semibold uppercase tracking-wider text-cyan-400">FAQ</span>
            <h2 className="mt-3 text-3xl font-semibold leading-tight text-white sm:text-4xl">
              Frequently asked.
            </h2>
            <p className="mt-4 text-slate-400">
              Read the <Link href="/faq" className="font-medium text-cyan-400 hover:underline">full FAQ</Link> for
              billing, security, and API details.
            </p>
          </Reveal>
          <Reveal delayMs={100}>
            <FaqAccordion items={FAQ_PREVIEW} dark />
          </Reveal>
        </div>
      </section>

      {/* ================= FINAL CTA ================= */}
      <section className="relative overflow-hidden px-6 py-32 text-center">
        <div
          aria-hidden="true"
          className="animate-aurora absolute inset-x-0 top-1/2 -z-10 mx-auto h-96 w-full max-w-4xl -translate-y-1/2 rounded-full bg-gradient-to-br from-cyan-500/25 via-violet-500/20 to-cyan-400/10 blur-3xl"
        />
        <Reveal variant="scale">
          <h2 className="mx-auto max-w-2xl text-4xl font-bold leading-tight tracking-tight text-white sm:text-5xl">
            Ready to get your first number?
          </h2>
          <p className="mx-auto mt-4 max-w-md text-slate-400">
            Sign up in under a minute — deposit only when you&apos;re ready to rent.
          </p>
          <MagneticButton
            href="/signup"
            className="mt-8 inline-block rounded-lg bg-gradient-to-r from-cyan-500 to-violet-600 px-9 py-4 font-medium text-white shadow-lg shadow-cyan-500/25 hover:shadow-xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400/50"
          >
            Create your account
          </MagneticButton>
        </Reveal>
      </section>
    </div>
  );
}
