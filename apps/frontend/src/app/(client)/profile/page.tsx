import Link from 'next/link';
import { backendFetch } from '@/lib/serverApi';
import { ApiKeyPanel } from '@/components/ApiKeyPanel';
import { Avatar } from '@/components/Avatar';

interface Me {
  email: string;
  rentalLimit: number;
  referralCode: string;
  createdAt: string;
}

interface Rental {
  status: string;
}

export default async function ProfilePage() {
  const [meRes, rentalsRes] = await Promise.all([backendFetch('/auth/me'), backendFetch('/rentals')]);
  const me: Me | null = meRes.ok ? await meRes.json() : null;
  const rentals: Rental[] = rentalsRes.ok ? await rentalsRes.json() : [];
  const activeCount = rentals.filter((r) => r.status === 'WAITING').length;

  if (!me) {
    return <p className="text-slate-500 text-sm">Could not load your profile.</p>;
  }

  return (
    <div className="max-w-2xl space-y-4">
      <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
        <div className="flex items-center gap-4">
          <Avatar name={me.email} size={56} />
          <div>
            <p className="text-lg font-semibold text-slate-900">{me.email}</p>
            <p className="text-xs text-slate-500">
              Member since {new Date(me.createdAt).toLocaleDateString(undefined, { year: 'numeric', month: 'long' })}
            </p>
          </div>
        </div>
      </div>

      <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
        <h2 className="mb-3 text-sm font-semibold text-slate-900">Account</h2>
        <dl className="grid grid-cols-2 gap-4 text-sm">
          <div>
            <dt className="text-slate-500">Active rentals</dt>
            <dd className="mt-0.5 text-slate-900">
              {activeCount} / {me.rentalLimit}
            </dd>
          </div>
          <div>
            <dt className="text-slate-500">Referral code</dt>
            <dd className="mt-0.5 font-mono text-slate-900">{me.referralCode}</dd>
          </div>
        </dl>
        <Link href="/referrals" className="mt-3 inline-block text-xs font-medium text-indigo-600 hover:underline">
          View referral program →
        </Link>
      </div>

      <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
        <h2 className="mb-3 text-sm font-semibold text-slate-900">Security</h2>
        <dl className="text-sm">
          <ApiKeyPanel />
        </dl>
        <p className="mt-4 text-xs text-slate-400">
          Webhook config and password change ship in Phase 2 — see docs/DASHBOARD_PLAN.md §A5.
        </p>
      </div>
    </div>
  );
}
