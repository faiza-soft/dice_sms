export default function AdminFraudPage() {
  return (
    <div>
      <h1 className="text-xl font-semibold">Fraud & Risk</h1>
      <p className="mt-2 text-white/70 text-sm">
        Phase 2 — suspicious-pattern alerts (multi-accounting, referral abuse, unusual rental
        velocity), chargeback/dispute tracker. Basic ban/adjust already exists on
        /admin/users for MVP. See docs/DASHBOARD_PLAN.md §B6.
      </p>
    </div>
  );
}
