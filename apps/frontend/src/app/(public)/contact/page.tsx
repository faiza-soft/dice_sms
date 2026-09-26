import { ContactForm } from '@/components/marketing/ContactForm';
import { Reveal } from '@/components/Reveal';
import { MailIcon, MessageSquareIcon, UsersIcon } from '@/components/icons';

export default function ContactPage() {
  return (
    <div className="min-h-screen bg-white px-6 py-16 dark:bg-slate-950">
      <div className="mx-auto max-w-7xl space-y-6">
        {/* ---- Hero ---- */}
        <Reveal>
          <div className="rounded-2xl border border-slate-200 bg-white p-8 shadow-sm dark:border-slate-800 dark:bg-slate-900">
            <div className="flex items-start gap-4">
              <span className="mt-1.5 h-7 w-1.5 shrink-0 rounded-full bg-indigo-600" />
              <div>
                <h1 className="text-3xl font-bold text-slate-900 dark:text-slate-100">Contact Us</h1>
                <p className="mt-2 max-w-2xl text-slate-500 dark:text-slate-400">
                  Reach out to the DiceSMS team for account help, rental issues, or any question about renting a
                  number — we&apos;re a small team, and every message gets read.
                </p>
              </div>
            </div>
          </div>
        </Reveal>

        {/* ---- Get in touch ---- */}
        <div>
          <Reveal delayMs={60}>
            <h2 className="text-xl font-bold text-slate-900 dark:text-slate-100">Get in Touch</h2>
          </Reveal>
          <div className="mt-4 grid gap-4 sm:grid-cols-2">
            <Reveal delayMs={100}>
              <div className="h-full rounded-2xl border border-indigo-100 bg-indigo-50/60 p-5 dark:border-indigo-500/20 dark:bg-indigo-500/10">
                <h3 className="font-semibold text-slate-900 dark:text-slate-100">Support:</h3>
                <p className="mt-1.5 text-sm text-slate-600 dark:text-slate-400">
                  Account help, rental issues, billing questions, or anything else — this is the one inbox our
                  small team watches.
                </p>
                <a
                  href="mailto:support@dicesms.com"
                  className="mt-3 flex items-center gap-1.5 text-sm font-medium text-indigo-600 hover:underline dark:text-indigo-400"
                >
                  <MessageSquareIcon width={15} height={15} /> support@dicesms.com
                </a>
              </div>
            </Reveal>
            <Reveal delayMs={140}>
              <div className="h-full rounded-2xl border border-indigo-100 bg-indigo-50/60 p-5 dark:border-indigo-500/20 dark:bg-indigo-500/10">
                <h3 className="font-semibold text-slate-900 dark:text-slate-100">Community:</h3>
                <p className="mt-1.5 text-sm text-slate-600 dark:text-slate-400">
                  A Telegram group for quick questions and updates, linked from your dashboard once it&apos;s
                  live.
                </p>
                <span className="mt-3 flex items-center gap-1.5 text-sm font-medium text-slate-400 dark:text-slate-500">
                  <UsersIcon width={15} height={15} /> Not live yet
                </span>
              </div>
            </Reveal>
          </div>
        </div>

        {/* ---- Response time ---- */}
        <Reveal delayMs={180}>
          <div className="rounded-2xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-slate-900">
            <h2 className="font-bold text-slate-900 dark:text-slate-100">Response Time</h2>
            <p className="mt-1.5 text-sm text-slate-600 dark:text-slate-400">
              We&apos;re a small team, so replies aren&apos;t instant — but every message gets read, and most get a
              reply within <span className="font-bold text-indigo-600 dark:text-indigo-400">one business day</span>.
            </p>
          </div>
        </Reveal>

        {/* ---- Send a message ---- */}
        <Reveal delayMs={220}>
          <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm dark:border-slate-800 dark:bg-slate-900 sm:p-8">
            <div className="grid gap-8 md:grid-cols-[1fr_1.2fr]">
              <div>
                <h2 className="text-xl font-bold text-slate-900 dark:text-slate-100">Send Us a Message</h2>
                <p className="mt-2 flex items-start gap-1.5 text-sm text-slate-500 dark:text-slate-400">
                  <MailIcon width={15} height={15} className="mt-0.5 shrink-0" />
                  Not sure who to contact? Use the form and it&apos;ll go straight to our support inbox.
                </p>
              </div>
              <ContactForm />
            </div>
          </div>
        </Reveal>
      </div>
    </div>
  );
}
