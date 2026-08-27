import { AdminEmptyState } from '@/components/admin/AdminEmptyState';
import { FileIcon } from '@/components/icons';

export default function AdminCmsPage() {
  return (
    <AdminEmptyState
      icon={FileIcon}
      title="Content"
      body="MVP-lite: a single announcement-banner text field + on/off toggle (the DaisySMS shutdown-notice pattern) for site-wide comms without a deploy. Full static-page editor and news/blog management are Phase 2. See docs/DASHBOARD_PLAN.md §B8."
    />
  );
}
