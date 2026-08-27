export default function ResetPasswordPage() {
  return (
    <section className="px-6 py-16 max-w-sm mx-auto">
      <h1 className="text-2xl font-semibold text-white">Set a new password</h1>
      <p className="mt-2 text-slate-400 text-sm">
        New password + confirm, reads a reset token from the URL query. See docs/WEBSITE_PLAN.md §6.
      </p>
    </section>
  );
}
