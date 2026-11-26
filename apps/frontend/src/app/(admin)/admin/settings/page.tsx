import { backendFetch } from '@/lib/serverApi';
import { AdminSettingsClient } from '@/components/admin/AdminSettingsClient';

export default async function AdminSettingsPage() {
  const [settingsRes, meRes] = await Promise.all([backendFetch('/admin/settings'), backendFetch('/auth/me')]);
  const settings = settingsRes.ok
    ? await settingsRes.json()
    : {
        siteName: 'DiceSMS',
        supportEmail: '',
        shortTermResendSurchargePercent: 60,
        providerLowBalanceThresholdCents: 500,
        durianCreditsPerDollar: 680,
        defaultRentMinutes: 20,
        depositMode: 'automatic',
        admins: [],
      };
  const me = meRes.ok ? await meRes.json() : null;

  // The page's own title header is rendered inside AdminSettingsClient
  // itself (not here) — the Add Admin button lives in that header row.
  return (
    <AdminSettingsClient
      initialSettings={settings}
      currentAdminId={me?.id ?? null}
      currentAdminFullName={me?.fullName ?? ''}
    />
  );
}
