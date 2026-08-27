import { AdminEmptyState } from '@/components/admin/AdminEmptyState';
import { TrendingUpIcon } from '@/components/icons';

export default function AdminReferralsPage() {
  return (
    <AdminEmptyState
      icon={TrendingUpIcon}
      title="Referral Payouts"
      body="Phase 2 — per-referrer earnings (pending vs. paid), abuse review queue for flagged self-referrals. Ships alongside the client-side referral feature. See docs/DASHBOARD_PLAN.md §B7."
    />
  );
}
