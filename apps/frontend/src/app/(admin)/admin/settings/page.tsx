import { backendFetch } from '@/lib/serverApi';
import { AdminSettingsClient } from '@/components/admin/AdminSettingsClient';

export default async function AdminSettingsPage() {
  const [settingsRes, meRes] = await Promise.all([backendFetch('/admin/settings'), backendFetch('/auth/me')]);
  const settings = settingsRes.ok
    ? await settingsRes.json()
    : { siteName: 'DiceSMS', supportEmail: '', admins: [] };
  const me = meRes.ok ? await meRes.json() : null;

  return (
    <div>
      <div className="mb-6">
        <h1 className="text-2xl font-bold text-slate-900">Settings</h1>
        <p className="mt-1 text-sm text-slate-500">Platform-wide configuration and admin access.</p>
      </div>
      <AdminSettingsClient initialSettings={settings} currentAdminId={me?.id ?? null} />
    </div>
  );
}
