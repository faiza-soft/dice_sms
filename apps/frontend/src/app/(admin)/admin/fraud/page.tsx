import { AdminEmptyState } from '@/components/admin/AdminEmptyState';
import { ShieldIcon } from '@/components/icons';

export default function AdminFraudPage() {
  return (
    <AdminEmptyState
      icon={ShieldIcon}
      title="Fraud & Risk"
      body="Phase 2 — suspicious-pattern alerts (multi-accounting, referral abuse, unusual rental velocity), chargeback/dispute tracker. Basic ban/adjust already exists on Users for MVP. See docs/DASHBOARD_PLAN.md §B6."
    />
  );
}
