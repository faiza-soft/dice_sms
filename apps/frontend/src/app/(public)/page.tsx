import Link from 'next/link';

interface ServiceOption {
  code: string;
  name: string;
  priceCents: number;
}

const CORE_API_URL = process.env.CORE_API_URL ?? 'http://backend:3000';

function formatPrice(cents: number) {
  return `$${(cents / 100).toFixed(2)}`;
}

const HOW_IT_WORKS = [
  { step: '1', title: 'Search a service', body: 'Pick from a growing catalog — WhatsApp, Telegram, banks, delivery apps, and more.' },
  { step: '2', title: 'Rent a number', body: 'Instant assignment, real phone number, no signup friction on the provider side.' },
  { step: '3', title: 'Get the code live', body: 'Your dashboard updates the moment an SMS code arrives — no manual refreshing.' },
  { step: '4', title: 'Pay only on success', body: 'Balance is debited only if a code is actually received. No code, no charge.' },
];

const FEATURES = [
  { title: 'Short & long-term rentals', body: 'A quick 7-minute rental for one-time signups, or keep a number alive for repeated codes.' },
  { title: 'Crypto-first wallet', body: 'Fast deposits, peer-to-peer transfers, full payment history with invoices.' },
  { title: 'sms-activate-compatible API', body: 'Existing automation scripts work against odoSMS with zero code changes.' },
  { title: 'Multi-provider reliability', body: 'Built on a provider-abstraction layer from day one — no single point of failure.' },
];

const FAQ_PREVIEW = [
  { q: 'Do I get charged if I don’t receive a code?', a: 'No — credits are only used if you receive the SMS code.' },
  { q: 'Can I use my own automation scripts?', a: 'Yes, the public API mirrors the sms-activate contract.' },
  { q: 'How do I add funds?', a: 'Deposits are crypto-first — see the Wallet page after signing up.' },
];

export default async function LandingPage() {
  const res = await fetch(`${CORE_API_URL}/services`, { cache: 'no-store' }).catch(() => null);
  const services: ServiceOption[] = res?.ok ? (await res.json()).slice(0, 8) : [];

  return (
    <>
      {/* Hero */}
      <section className="px-6 py-24 max-w-3xl mx-auto text-center">
        <h1 className="text-4xl md:text-5xl font-bold tracking-tight">
          Rent a number. Get the code. Done.
        </h1>
        <p className="mt-4 text-white/70 text-lg">
          odoSMS is a virtual phone number rental platform for SMS/OTP verification — pay only
          when a code actually arrives.
        </p>
        <div className="mt-8 flex justify-center gap-4">
          <Link href="/signup" className="rounded bg-white text-black px-6 py-3 font-medium">
            Get Started
          </Link>
          <Link href="/pricing" className="rounded border border-white/20 px-6 py-3 font-medium">
            See Pricing
          </Link>
        </div>
      </section>

      {/* Trust bar */}
      <section className="border-y border-white/10 py-6">
        <div className="max-w-3xl mx-auto px-6 flex flex-wrap justify-center gap-x-10 gap-y-2 text-sm text-white/60">
          <span>{services.length > 0 ? `${services.length}+ services (growing)` : 'A growing service catalog'}</span>
          <span>No code, no charge</span>
          <span>API-ready for automation</span>
        </div>
      </section>

      {/* How It Works */}
      <section className="px-6 py-16 max-w-4xl mx-auto">
        <h2 className="text-2xl font-semibold text-center mb-10">How It Works</h2>
        <div className="grid sm:grid-cols-2 md:grid-cols-4 gap-6">
          {HOW_IT_WORKS.map((s) => (
            <div key={s.step}>
              <div className="text-white/40 text-sm mb-1">Step {s.step}</div>
              <h3 className="font-medium mb-1">{s.title}</h3>
              <p className="text-sm text-white/60">{s.body}</p>
            </div>
          ))}
        </div>
      </section>

      {/* Feature highlights */}
      <section className="px-6 py-16 max-w-4xl mx-auto">
        <h2 className="text-2xl font-semibold text-center mb-10">Built for reliability</h2>
        <div className="grid sm:grid-cols-2 gap-6">
          {FEATURES.map((f) => (
            <div key={f.title} className="rounded border border-white/10 p-5">
              <h3 className="font-medium mb-1">{f.title}</h3>
              <p className="text-sm text-white/60">{f.body}</p>
            </div>
          ))}
        </div>
      </section>

      {/* Popular services preview */}
      {services.length > 0 && (
        <section className="px-6 py-16 max-w-4xl mx-auto">
          <h2 className="text-2xl font-semibold text-center mb-10">Popular services</h2>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
            {services.map((s) => (
              <div key={s.code} className="rounded border border-white/10 p-4 text-center">
                <p className="font-medium">{s.name}</p>
                <p className="text-sm text-white/60 mt-1">{formatPrice(s.priceCents)}</p>
              </div>
            ))}
          </div>
          <p className="text-center mt-6">
            <Link href="/pricing" className="underline text-sm text-white/70">
              See full pricing →
            </Link>
          </p>
        </section>
      )}

      {/* Developer callout */}
      <section className="px-6 py-16 max-w-2xl mx-auto text-center border-t border-white/10">
        <h2 className="text-xl font-semibold mb-2">Building automation?</h2>
        <p className="text-white/60 text-sm mb-4">
          odoSMS ships an sms-activate-compatible public API — existing scripts and bots work
          without modification.
        </p>
        <Link href="/api" className="underline text-sm">
          Read the API docs →
        </Link>
      </section>

      {/* FAQ preview */}
      <section className="px-6 py-16 max-w-2xl mx-auto">
        <h2 className="text-2xl font-semibold text-center mb-8">Frequently asked</h2>
        <div className="space-y-4">
          {FAQ_PREVIEW.map((item) => (
            <div key={item.q} className="border-b border-white/10 pb-4">
              <p className="font-medium">{item.q}</p>
              <p className="text-sm text-white/60 mt-1">{item.a}</p>
            </div>
          ))}
        </div>
        <p className="text-center mt-6">
          <Link href="/faq" className="underline text-sm text-white/70">
            See all FAQs →
          </Link>
        </p>
      </section>

      {/* Final CTA */}
      <section className="px-6 py-20 text-center border-t border-white/10">
        <h2 className="text-2xl font-semibold mb-4">Ready to get your first number?</h2>
        <Link href="/signup" className="rounded bg-white text-black px-6 py-3 font-medium">
          Create your account
        </Link>
      </section>
    </>
  );
}
