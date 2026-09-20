import { ForgotPasswordForm } from '@/components/ForgotPasswordForm';

export default function ForgotPasswordPage() {
  // min-h-screen + its own bg: (public)/layout.tsx's outer wrapper is
  // permanently bg-slate-950 with no light variant, so a page has to paint
  // its own light-capable background over the full viewport area or the
  // parent's dark backdrop just shows through in light mode — same pattern
  // Home/Pricing's own root wrapper already established.
  return (
    <section className="min-h-screen bg-white px-6 py-16 dark:bg-slate-950">
      <div className="mx-auto max-w-sm">
        <h1 className="text-2xl font-semibold text-slate-900 dark:text-white">Reset your password</h1>
        <p className="mt-2 text-slate-500 dark:text-slate-400 text-sm">
          Enter the email on your account and we&apos;ll send you a link to set a new password.
        </p>
        <div className="mt-6">
          <ForgotPasswordForm />
        </div>
      </div>
    </section>
  );
}
