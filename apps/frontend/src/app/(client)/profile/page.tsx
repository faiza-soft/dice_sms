import { backendFetch } from '@/lib/serverApi';
import { ApiKeyPanel } from '@/components/ApiKeyPanel';

interface Me {
  email: string;
  balanceCents: number;
  rentalLimit: number;
  referralCode: string;
}

export default async function ProfilePage() {
  const res = await backendFetch('/auth/me');
  const me: Me | null = res.ok ? await res.json() : null;

  return (
    <div className="max-w-md">
      <h1 className="text-xl font-semibold mb-6">Profile</h1>
      {me ? (
        <dl className="space-y-4 text-sm">
          <div>
            <dt className="text-white/50">Email</dt>
            <dd>{me.email}</dd>
          </div>
          <div>
            <dt className="text-white/50">Rental limit</dt>
            <dd>0 / {me.rentalLimit} active</dd>
          </div>
          <div>
            <dt className="text-white/50">Referral code</dt>
            <dd className="font-mono">{me.referralCode}</dd>
          </div>
          <ApiKeyPanel />
        </dl>
      ) : (
        <p className="text-white/50 text-sm">Could not load your profile.</p>
      )}
      <p className="mt-8 text-xs text-white/40">
        Webhook config and password change ship in Phase 2 — see docs/DASHBOARD_PLAN.md §A5.
      </p>
    </div>
  );
}
