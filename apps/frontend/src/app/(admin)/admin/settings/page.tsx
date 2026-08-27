import { AdminEmptyState } from '@/components/admin/AdminEmptyState';
import { SettingsIcon } from '@/components/icons';

export default function AdminSettingsPage() {
  return (
    <AdminEmptyState
      icon={SettingsIcon}
      title="Settings"
      body="Admin team management (invite admins, assign the 'admin' role used by proxy.ts), general site settings. Dynamic pricing engine config is Phase 2. See docs/DASHBOARD_PLAN.md §B9."
    />
  );
}
