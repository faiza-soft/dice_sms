import Link from 'next/link';
import { Reveal } from '@/components/Reveal';
import { LiveInboxDemo } from '@/components/marketing/LiveInboxDemo';
import { MagneticButton } from '@/components/marketing/MagneticButton';
import { FaqAccordion } from '@/components/marketing/FaqAccordion';
import { ScrollParallax } from '@/components/marketing/ScrollParallax';
import { SectionDivider } from '@/components/marketing/SectionDivider';
import { ServiceAvatar } from '@/components/marketing/ServiceAvatar';
import { HomePricingGrid } from '@/components/marketing/HomePricingGrid';
import {
  CheckIcon,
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

// Three steps (not four) — matches the reference's step count. "Pay only on
// success" is still communicated, just folded into step 3's body instead of
// getting its own numbered step, so the count stays honest to a real
// 3-beat flow rather than padding it out.
const HOW_IT_WORKS = [
  { title: 'Choose a service', body: 'Pick from the catalog — WhatsApp, Telegram, Google, and more.', icon: PhoneIcon },
  { title: 'Rent your number', body: 'A real number is assigned instantly. Fund it from your crypto wallet.', icon: LayersIcon },
  { title: 'Receive the code', body: 'It lands in your dashboard in seconds. No code, no charge — automatic.', icon: MessageSquareIcon },
];

const FAQ_PREVIEW = [
  { q: 'Do I get charged if I don’t receive a code?', a: 'No — credits are only used if you receive the SMS code. If the rental expires with nothing delivered, your balance is untouched.' },
  { q: 'Can I use my own automation scripts?', a: 'Yes, the public API mirrors the sms-activate contract, so existing bots and scripts work with zero code changes.' },
  { q: 'How do I add funds?', a: 'Deposits are crypto-first — generate an address from the Wallet page after signing up and top up in a couple of minutes.' },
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
              <form action="/pricing" method="GET" className="mx-auto mt-8 flex max-w-md items-center gap-2 lg:mx-0">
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

      {/* ================= A SAFER WAY (icon strip) ================= */}
      {services.length > 0 && (
        <section className="bg-slate-900 px-6 py-20">
          <div className="mx-auto max-w-4xl text-center">
            <Reveal>
              <span className="text-xs font-semibold uppercase tracking-wider text-cyan-400">Catalog</span>
              <h2 className="mt-3 text-3xl font-semibold leading-tight text-white sm:text-4xl">
                A safer way to keep your number private.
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
      <section className="border-t border-white/5 px-6 py-28">
        <div className="mx-auto max-w-4xl text-center">
          <Reveal>
            <span className="text-xs font-semibold uppercase tracking-wider text-cyan-400">Process</span>
            <h2 className="mt-3 text-3xl font-semibold leading-tight text-white sm:text-4xl">How it works.</h2>
            <p className="mt-3 text-slate-400">Three steps from signup to code — no risk at any of them.</p>
          </Reveal>

          <div className="mt-16 grid gap-8 sm:grid-cols-3">
            {HOW_IT_WORKS.map((s, i) => (
              <Reveal key={s.title} delayMs={i * 100}>
                <div className="relative rounded-2xl border border-white/10 bg-white/5 p-6 pt-9 shadow-sm">
                  <span className="absolute -top-5 left-1/2 flex h-10 w-10 -translate-x-1/2 items-center justify-center rounded-full bg-gradient-to-br from-cyan-500 to-violet-600 text-sm font-semibold text-white shadow-lg shadow-cyan-500/20">
                    {i + 1}
                  </span>
                  <s.icon className="mx-auto text-cyan-400" width={22} height={22} />
                  <h3 className="mt-3 font-semibold text-white">{s.title}</h3>
                  <p className="mt-1.5 text-sm text-slate-400">{s.body}</p>
                </div>
              </Reveal>
            ))}
          </div>

          <Reveal delayMs={HOW_IT_WORKS.length * 100} className="mt-12">
            <Link
              href="/signup"
              className="inline-flex items-center gap-1.5 rounded-lg bg-gradient-to-r from-cyan-500 to-violet-600 px-7 py-3.5 font-medium text-white shadow-lg shadow-cyan-500/20 hover:shadow-cyan-500/30"
            >
              Start Verifying →
            </Link>
          </Reveal>
        </div>
      </section>

      {/* ================= WHY TRUST US (real numbers, no invented reviews — see discussion with user) ================= */}
      <section className="border-t border-white/5 px-6 py-28">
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

      {/* ================= FAQ ================= */}
      <section className="border-t border-white/5 bg-slate-900 px-6 py-28">
        <div className="mx-auto grid max-w-5xl gap-10 lg:grid-cols-[1fr_1.4fr]">
          <Reveal>
            <span className="inline-flex items-center gap-2 rounded-full border border-cyan-400/20 bg-cyan-500/10 px-3 py-1 text-xs font-medium text-cyan-300">
              <span className="h-1.5 w-1.5 rounded-full bg-cyan-400" /> Got questions?
            </span>
            <h2 className="mt-4 text-3xl font-semibold leading-tight text-white sm:text-4xl">Frequently asked.</h2>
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
    </div>
  );
}
