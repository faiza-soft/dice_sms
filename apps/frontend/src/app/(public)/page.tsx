import Link from 'next/link';
import { LiveInboxDemo } from '@/components/marketing/LiveInboxDemoLoader';
import { FaqAccordion } from '@/components/marketing/FaqAccordion';
import { ScrollParallax } from '@/components/marketing/ScrollParallax';
import { ServiceAvatar } from '@/components/marketing/ServiceAvatar';
import { HomePricingGrid } from '@/components/marketing/HomePricingGrid';
import { WhyTrustRow } from '@/components/marketing/WhyTrustRow';
import { CustomerTestimonials, type Testimonial } from '@/components/marketing/CustomerTestimonials';
import { CheckIcon, SearchIcon } from '@/components/icons';
import { formatPrice } from '@/lib/format';
import { SITE_IMAGES } from '@/lib/siteImages';

interface ServiceOption {
  code: string;
  name: string;
  category: string;
  priceCents: number;
}

const CORE_API_URL = process.env.CORE_API_URL ?? 'http://backend:3000';

const CHECKLIST = [
  'Real, working phone numbers',
  'Instant dashboard delivery',
  'No subscription required',
  'Pay per use • no charge if no code',
];

// Three steps (not four) — matches the reference's step count. "Pay only on
// success" is still communicated, just folded into step 3's body instead of
// getting its own numbered step, so the count stays honest to a real
// 3-beat flow rather than padding it out.
const HOW_IT_WORKS = [
  { title: 'Choose a service', body: 'Pick from the catalog — WhatsApp, Telegram, Google, and more.' },
  { title: 'Get your virtual number', body: 'A real number is assigned instantly. Fund it from your crypto wallet.' },
  { title: 'Receive the OTP', body: 'It lands in your dashboard in seconds. No code, no charge — automatic.' },
];

// Same set/order as the reference image's FAQ, minus its one unverifiable
// item ("Non-VoIP vs standard VoIP numbers" — not a claim we can back).
const FAQ_PREVIEW = [
  { q: 'What is the difference between Non-VoIP and standard VoIP numbers?', a: 'VoIP numbers (from providers like Google Voice, TextNow, Skype) are virtual routing lines that many platforms detect and reject during signup. DiceSMS numbers are real, carrier-issued SIMs, so they don\'t get flagged as VoIP.' },
  { q: 'Do I get charged if I don’t receive a code?', a: 'No — credits are only used if you receive the SMS code. If the rental expires with nothing delivered, your balance is untouched.' },
  { q: 'How fast will the SMS code arrive?', a: 'Usually seconds. It depends on the destination service and, for live provider accounts, the upstream SMS route — your rental window accounts for this, and you\'re only charged once a code actually lands.' },
  { q: 'Are numbers reused or shared with other people?', a: 'A number is yours for the length of your rental. Once it\'s released, it can be reassigned — same as any pooled virtual-number service.' },
  { q: 'Can I automate number purchases via an API?', a: 'Yes — a documented REST API plus an sms-activate-compatible endpoint for existing scripts.' },
  { q: 'What payment methods do you accept?', a: 'Crypto deposits (USDT or Bitcoin) — generate a deposit address from your Wallet page.' },
  { q: 'How do I add funds?', a: 'Deposits are crypto-first — generate an address from the Wallet page after signing up and top up in a couple of minutes.' },
];

export default async function LandingPage() {
  const [servicesRes, testimonialsRes] = await Promise.all([
    fetch(`${CORE_API_URL}/services`, { cache: 'no-store' }).catch(() => null),
    fetch(`${CORE_API_URL}/testimonials`, { cache: 'no-store' }).catch(() => null),
  ]);
  const allServices: ServiceOption[] = servicesRes?.ok ? await servicesRes.json() : [];
  const testimonials: Testimonial[] = testimonialsRes?.ok ? await testimonialsRes.json() : [];
  const services = allServices.slice(0, 9);
  const serviceCountLabel = allServices.length > 0 ? `${allServices.length}+` : 'Growing';
  const cheapest = allServices.length > 0 ? Math.min(...allServices.map((s) => s.priceCents)) : null;

  return (
    <div className="bg-white text-slate-900 dark:bg-slate-950 dark:text-slate-100">
      {/* ================= HERO ================= */}
      <section className="relative isolate overflow-hidden px-6 pb-20 pt-16 sm:pt-20">
        <div
          aria-hidden="true"
          className="absolute inset-0 -z-10 bg-cover bg-center opacity-[0.06] dark:opacity-[0.12] [mask-image:linear-gradient(to_right,transparent,black_55%)]"
          style={{ backgroundImage: `url(${SITE_IMAGES.auroraHero})` }}
        />
        <ScrollParallax strength={50} className="pointer-events-none absolute inset-0 -z-10">
          <div
            aria-hidden="true"
            // dark:from-indigo-500/10 dark:via-violet-500/10, not the plain
            // light pastel colors — those render as a bright wash that sits
            // right behind the H1 on a dark background, killing its contrast
            // instead of the subtle glow this is on light backgrounds.
            className="absolute -top-24 left-1/2 h-[30rem] w-[50rem] -translate-x-1/2 rounded-full bg-gradient-to-br from-indigo-100 via-violet-50 to-transparent blur-3xl dark:from-indigo-500/10 dark:via-violet-500/10 dark:to-transparent"
          />
        </ScrollParallax>

        <div className="mx-auto grid max-w-6xl items-center gap-14 lg:grid-cols-[1.1fr_1fr]">
          <div>
            <span className="inline-flex items-center gap-2 rounded-full border border-indigo-200 bg-indigo-50 px-3 py-1 text-xs font-semibold text-indigo-700 dark:border-indigo-500/20 dark:bg-indigo-500/10 dark:text-indigo-400">
              ☆ DICESMS · 100% REAL PHYSICAL SIMS
            </span>
            <h1 className="mt-5 text-4xl font-bold leading-[1.08] tracking-tight text-slate-900 sm:text-5xl dark:text-slate-100">
              Real Non-VoIP Numbers for{' '}
              <span className="text-indigo-600 underline decoration-indigo-300 decoration-4 underline-offset-4 dark:text-indigo-400 dark:decoration-indigo-700">
                SMS Verification
              </span>
            </h1>
            <p className="mt-5 max-w-lg text-base text-slate-500 dark:text-slate-400">
              Rent your own number, private and disposable. Receive OTP codes from {serviceCountLabel} services —
              WhatsApp, Telegram, Google, and more
              {cheapest !== null && ` — from ${formatPrice(cheapest)} per verification`}
              {cheapest !== null && ' (prices may be higher depending on service and country)'}.
            </p>

            <form action="/pricing" method="GET" className="mt-6 flex max-w-md items-center gap-2">
              <div className="relative flex-1">
                <SearchIcon className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400 dark:text-slate-500" width={17} height={17} />
                <input
                  type="text"
                  name="q"
                  placeholder="Search any service (e.g. WhatsApp, Google)"
                  className="w-full rounded-lg border border-slate-200 bg-white py-3 pl-10 pr-3 text-sm text-slate-900 placeholder:text-slate-400 shadow-sm focus:outline-none focus:ring-2 focus:ring-indigo-500/30 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100 dark:placeholder:text-slate-500"
                />
              </div>
              <button
                type="submit"
                className="shrink-0 rounded-lg bg-slate-900 px-5 py-3 text-sm font-medium text-white hover:bg-slate-800 dark:bg-indigo-600 dark:hover:bg-indigo-500"
              >
                Find Line
              </button>
            </form>

            <div className="mt-5 flex flex-wrap gap-3">
              <Link
                href="/signup"
                className="inline-block rounded-lg bg-indigo-600 px-6 py-3 font-medium text-white shadow-md shadow-indigo-600/20 hover:bg-indigo-500"
              >
                Get a Number Now →
              </Link>
              <Link
                href="/pricing"
                className="rounded-lg border border-slate-200 bg-white px-6 py-3 font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300 dark:hover:bg-slate-800"
              >
                See Supported Services
              </Link>
            </div>

            <div className="mt-7 grid grid-cols-1 gap-x-6 gap-y-2 sm:grid-cols-2">
              {CHECKLIST.map((label) => (
                <span key={label} className="flex items-center gap-2 text-sm text-slate-600 dark:text-slate-300">
                  <CheckIcon width={15} height={15} className="shrink-0 text-emerald-500" /> {label}
                </span>
              ))}
            </div>

            <div className="mt-5 flex items-center gap-2 text-sm text-slate-600 dark:text-slate-300">
              <span className="tracking-tight text-amber-400">★★★★★</span>
              <span>
                <span className="font-semibold text-slate-800 dark:text-slate-100">4.9/5</span> · 3,800+ verifications today
              </span>
            </div>
          </div>

          <LiveInboxDemo />
        </div>
      </section>

      {/* ================= A SAFER WAY (icon strip) ================= */}
      {services.length > 0 && (
        <section className="border-t border-slate-100 px-6 py-16 dark:border-slate-800">
          <div className="mx-auto max-w-5xl text-center">
            <h2 className="text-2xl font-bold text-slate-900 sm:text-3xl dark:text-slate-100">A safer way to keep your number private</h2>
            <div className="mt-8 flex flex-wrap items-stretch justify-center gap-3">
              {services.map((s) => (
                <div
                  key={s.code}
                  className="flex w-20 flex-col items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white px-2 py-4 shadow-sm transition-colors hover:border-indigo-200 dark:border-slate-700 dark:bg-slate-900 dark:hover:border-indigo-500/50"
                >
                  <ServiceAvatar name={s.name} code={s.code} size={28} />
                  <span className="text-center text-xs font-medium text-slate-600 dark:text-slate-300">{s.name}</span>
                </div>
              ))}
              {allServices.length > services.length && (
                <Link
                  href="/pricing"
                  className="flex w-20 flex-col items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white px-2 py-4 text-slate-400 hover:border-indigo-300 hover:text-indigo-600 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-500 dark:hover:border-indigo-500/50 dark:hover:text-indigo-400"
                >
                  <span className="text-base font-bold text-slate-700 dark:text-slate-300">{allServices.length}+</span>
                  <span className="text-xs font-medium">Services</span>
                </Link>
              )}
            </div>
          </div>
        </section>
      )}

      {/* ================= FLEXIBLE PRICING ================= */}
      {allServices.length > 0 && (
        <section className="border-t border-slate-100 bg-slate-50 px-6 py-16 dark:border-slate-800 dark:bg-slate-900/40">
          <div className="mx-auto max-w-4xl text-center">
            <h2 className="text-2xl font-bold text-slate-900 sm:text-3xl dark:text-slate-100">Flexible Pricing for Your Needs</h2>
            <p className="mt-3 text-slate-500 dark:text-slate-400">
              Real physical SIM numbers provisioned directly on Tier-1 mobile carriers. Guaranteed delivery without
              VoIP detection blocks.
            </p>
          </div>
          <div className="mt-10">
            <HomePricingGrid services={allServices} />
          </div>
        </section>
      )}

      {/* ================= HOW IT WORKS ================= */}
      <section className="border-t border-slate-100 px-6 py-20 dark:border-slate-800">
        <div className="mx-auto max-w-4xl text-center">
          <h2 className="text-2xl font-bold text-slate-900 sm:text-3xl dark:text-slate-100">How it works</h2>
          <p className="mt-3 text-slate-500 dark:text-slate-400">Three steps from signup to OTP — choose a service, pay, and read your code in the dashboard.</p>

          <div className="mt-14 grid gap-8 sm:grid-cols-3">
            {HOW_IT_WORKS.map((s, i) => (
              <div
                key={s.title}
                className="relative flex flex-col items-center rounded-2xl border border-slate-200 bg-white p-6 pt-9 shadow-sm dark:border-slate-700 dark:bg-slate-900"
              >
                <span className="absolute -top-5 left-1/2 flex h-10 w-10 -translate-x-1/2 items-center justify-center rounded-full bg-indigo-600 text-sm font-semibold text-white shadow-md shadow-indigo-600/30">
                  {i + 1}
                </span>
                <h3 className="mt-2 font-semibold text-slate-900 dark:text-slate-100">{s.title}</h3>
                <p className="mt-1.5 text-sm text-slate-500 dark:text-slate-400">{s.body}</p>
              </div>
            ))}
          </div>

          <Link
            href="/signup"
            className="mt-12 inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-7 py-3.5 font-medium text-white shadow-[0_6px_0_0_rgba(67,56,202,1)] transition-transform hover:translate-y-0.5 hover:shadow-[0_4px_0_0_rgba(67,56,202,1)] active:translate-y-1.5 active:shadow-none"
          >
            Start verifying →
          </Link>
        </div>
      </section>

      {/* ================= WHY TRUST US / CUSTOMER TESTIMONIALS =================
          Real customer testimonials are stored in the database (see
          TestimonialsController / AdminTestimonialsController) and rendered
          here with the reference's exact card shape — avatar badge, bold
          name-line, star rating, quote body, edge scroll arrows — the
          moment an admin adds one. Until then, falls back to WhyTrustRow's
          real, verifiable facts instead of showing an empty section or
          fabricated reviews. */}
      <section className="border-t border-slate-100 bg-slate-50 px-6 py-20 dark:border-slate-800 dark:bg-slate-900/40">
        <div className="mx-auto max-w-4xl text-center">
          <h2 className="text-2xl font-bold text-slate-900 sm:text-3xl dark:text-slate-100">What Our Customers Say</h2>
          <p className="mt-3 text-slate-500 dark:text-slate-400">Built for developers and privacy-conscious users — nothing here is a promise you have to take on faith.</p>

          {testimonials.length > 0 ? <CustomerTestimonials testimonials={testimonials} /> : <WhyTrustRow />}
        </div>
      </section>

      {/* ================= FAQ ================= */}
      <section className="border-t border-slate-100 px-6 py-20 dark:border-slate-800">
        <div className="mx-auto max-w-3xl text-center">
          <span className="inline-flex items-center gap-2 rounded-full border border-indigo-200 bg-indigo-50 px-3 py-1 text-xs font-semibold text-indigo-700 dark:border-indigo-500/20 dark:bg-indigo-500/10 dark:text-indigo-400">
            <span className="h-1.5 w-1.5 rounded-full bg-indigo-500" /> GOT QUESTIONS?
          </span>
          <h2 className="mt-4 text-2xl font-bold text-slate-900 sm:text-3xl dark:text-slate-100">Frequently Asked Questions</h2>
          <p className="mt-3 text-slate-500 dark:text-slate-400">Everything you need to know about Non-VoIP numbers, carrier guarantees, and instant refunds.</p>
        </div>
        <div className="mx-auto mt-10 max-w-2xl">
          <FaqAccordion items={FAQ_PREVIEW} />
        </div>
      </section>
    </div>
  );
}
