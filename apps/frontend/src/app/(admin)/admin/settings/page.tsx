import { backendFetch } from '@/lib/serverApi';
import { AdminSettingsClient } from '@/components/admin/AdminSettingsClient';
import { DashboardPageHeader } from '@/components/DashboardPageHeader';

export default async function AdminSettingsPage() {
  const [settingsRes, meRes] = await Promise.all([backendFetch('/admin/settings'), backendFetch('/auth/me')]);
  const settings = settingsRes.ok
    ? await settingsRes.json()
    : { siteName: 'DiceSMS', supportEmail: '', shortTermResendSurchargePercent: 60, admins: [] };
  const me = meRes.ok ? await meRes.json() : null;

  return (
    <div>
      <DashboardPageHeader title="Settings" subtitle="Platform-wide configuration and admin access." />
      <AdminSettingsClient initialSettings={settings} currentAdminId={me?.id ?? null} />
    </div>
  );
}
