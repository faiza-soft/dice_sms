import Link from 'next/link';
import { PageHeader } from '@/components/marketing/PageHeader';
import { FaqAccordion } from '@/components/marketing/FaqAccordion';
import { Reveal } from '@/components/Reveal';

const CATEGORIES = [
  {
    name: 'Billing',
    items: [
      {
        q: 'Do I get charged if I don’t receive a code?',
        a: 'No. Balance is only debited the moment a verification code actually arrives on the rented number. If the rental window expires with nothing delivered, it cancels automatically and your credits are untouched.',
      },
      {
        q: 'What payment methods are supported?',
        a: 'Deposits are crypto-first — generate a deposit address from the Wallet page and your balance updates once the network confirms the payment.',
      },
      {
        q: 'Is there a minimum deposit?',
        a: 'The Wallet page enforces a small minimum per deposit to keep transaction fees from eating into low-value top-ups.',
      },
    ],
  },
  {
    name: 'Account & Security',
    items: [
      {
        q: 'How do I reset my password?',
        a: 'Use the "Forgot password" link on the login page — it emails you a reset link tied to your account.',
      },
      {
        q: 'What is the API key for?',
        a: 'It authenticates automation scripts against the public API instead of your login session. Generate it from the Profile page — it\'s shown once, only its hash is stored afterward, so keep it somewhere safe.',
      },
      {
        q: 'Can I send balance to another account?',
        a: 'Yes, from the Wallet page, once transfers are enabled on your account (off by default as a safety measure). Transfers require the recipient\'s email and go through instantly.',
      },
    ],
  },
  {
    name: 'Using the API',
    items: [
      {
        q: 'Is the API compatible with sms-activate scripts?',
        a: 'Yes — the legacy endpoint mirrors the sms-activate action/response contract, so existing bots and scripts work with zero code changes beyond pointing at DiceSMS.',
      },
      {
        q: 'What are the rate limits?',
        a: 'Both API surfaces are limited to 120 requests per minute per IP.',
      },
      {
        q: 'How many rentals can I have active at once?',
        a: 'The default concurrent-rental limit is 20 per account, visible on your Profile page.',
      },
    ],
  },
  {
    name: 'Refunds & Support',
    items: [
      {
        q: 'A number never received the code — what happens?',
        a: 'The rental expires on its own and no charge is made. You\'re free to rent another number for the same service immediately.',
      },
      {
        q: 'How do I reach support?',
        a: 'The Contact page has a direct email link and a form — most messages get a reply within a day.',
      },
    ],
  },
];

export default function FaqPage() {
  return (
    <>
      <PageHeader
        eyebrow="FAQ"
        title="Frequently asked questions"
        subtitle="Billing, account security, the API, and support — the questions that come up most."
      />
      <section className="px-6 pb-24">
        <div className="mx-auto max-w-2xl space-y-10">
          {CATEGORIES.map((cat, i) => (
            <Reveal key={cat.name} delayMs={i * 60}>
              <h2 className="mb-3 text-sm font-semibold uppercase tracking-wide text-cyan-400">{cat.name}</h2>
              <FaqAccordion items={cat.items} dark />
            </Reveal>
          ))}
          <Reveal delayMs={CATEGORIES.length * 60} className="text-center">
            <p className="text-sm text-slate-500">
              Still stuck?{' '}
              <Link href="/contact" className="font-medium text-cyan-400 hover:underline">
                Contact support
              </Link>
            </p>
          </Reveal>
        </div>
      </section>
    </>
  );
}
