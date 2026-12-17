import Link from 'next/link';
import { PageHeader } from '@/components/marketing/PageHeader';
import { FaqAccordion } from '@/components/marketing/FaqAccordion';
import { Reveal } from '@/components/Reveal';
import { SITE_IMAGES } from '@/lib/siteImages';
import { visitorHeaders } from '@/lib/visitorHeaders';

interface FaqItem {
  id: string;
  category: string;
  question: string;
  answer: string;
}

const CORE_API_URL = process.env.CORE_API_URL ?? 'http://backend:3000';

export default async function FaqPage() {
  const visitor = await visitorHeaders();
  const res = await fetch(`${CORE_API_URL}/faq`, { cache: 'no-store', headers: visitor }).catch(() => null);
  const items: FaqItem[] = res?.ok ? await res.json() : [];

  const categories = Array.from(new Set(items.map((i) => i.category))).map((name) => ({
    name,
    items: items.filter((i) => i.category === name).map((i) => ({ q: i.question, a: i.answer })),
  }));

  return (
    <>
      <PageHeader
        eyebrow="FAQ"
        title="Frequently asked questions"
        subtitle="Billing, account security, the API, and support — the questions that come up most."
        image={SITE_IMAGES.aurora}
      />
      <section className="min-h-screen bg-white px-6 pb-24 dark:bg-slate-950">
        <div className="mx-auto max-w-7xl space-y-10">
          {categories.map((cat, i) => (
            <Reveal key={cat.name} delayMs={i * 60}>
              <h2 className="mb-3 text-sm font-semibold uppercase tracking-wide text-cyan-600 dark:text-cyan-400">{cat.name}</h2>
              <FaqAccordion items={cat.items} />
            </Reveal>
          ))}
          {categories.length === 0 && (
            <p className="text-center text-sm text-slate-500 dark:text-slate-400">No FAQ entries yet.</p>
          )}
          <Reveal delayMs={categories.length * 60} className="text-center">
            <p className="text-sm text-slate-500 dark:text-slate-400">
              Still stuck?{' '}
              <Link href="/contact" className="font-medium text-cyan-600 hover:underline dark:text-cyan-400">
                Contact support
              </Link>
            </p>
          </Reveal>
        </div>
      </section>
    </>
  );
}
