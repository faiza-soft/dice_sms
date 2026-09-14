import { PageHeader } from '@/components/marketing/PageHeader';
import { ContactForm } from '@/components/marketing/ContactForm';
import { Reveal } from '@/components/Reveal';
import { MessageSquareIcon, UsersIcon } from '@/components/icons';
import { SITE_IMAGES } from '@/lib/siteImages';

export default function ContactPage() {
  return (
    <>
      <PageHeader
        eyebrow="Contact"
        title="Talk to us"
        subtitle="We're a small team — every message gets read, and most get a reply within a day."
        image={SITE_IMAGES.starfield}
      />
      <section className="px-6 pb-24">
        <div className="mx-auto grid max-w-4xl gap-6 md:grid-cols-[1fr_1.2fr]">
          <div className="space-y-4">
            <Reveal>
              <a
                href="mailto:support@dicesms.com"
                className="flex items-center gap-3 rounded-2xl border border-white/10 bg-white/5 p-4 shadow-lg shadow-black/20 backdrop-blur-sm transition-colors hover:border-cyan-400/30"
              >
                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-cyan-500/10 text-cyan-400">
                  <MessageSquareIcon width={18} height={18} />
                </span>
                <div>
                  <p className="text-sm font-medium text-white">Email support</p>
                  <p className="text-sm text-slate-400">support@dicesms.com</p>
                </div>
              </a>
            </Reveal>
            <Reveal delayMs={80}>
              <div className="flex items-center gap-3 rounded-2xl border border-white/10 bg-white/5 p-4 shadow-lg shadow-black/20 backdrop-blur-sm">
                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-cyan-500/10 text-cyan-400">
                  <UsersIcon width={18} height={18} />
                </span>
                <div>
                  <p className="text-sm font-medium text-white">Community</p>
                  <p className="text-sm text-slate-400">Telegram group — linked from your dashboard once live</p>
                </div>
              </div>
            </Reveal>
          </div>
          <Reveal delayMs={120}>
            <ContactForm />
          </Reveal>
        </div>
      </section>
    </>
  );
}
