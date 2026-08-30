import Link from 'next/link';
import { AvatarUploader } from './AvatarUploader';
import { ApiKeyPanel } from './ApiKeyPanel';
import { TwoFactorPanel } from './TwoFactorPanel';
import { DeleteAccountPanel } from './DeleteAccountPanel';
import { KeyIcon, LinkIcon, LockIcon, UserCircleIcon } from './icons';

interface Me {
  id: string;
  email: string;
  avatarUrl: string | null;
  rentalLimit: number;
  referralCode: string;
  createdAt: string;
  emailVerified: boolean;
  twoFactorEnabled: boolean;
  hasApiKey: boolean;
}

export function ProfileClient({ me, activeCount }: { me: Me; activeCount: number }) {
  const memberSince = new Date(me.createdAt).toLocaleDateString(undefined, { year: 'numeric', month: 'long', day: 'numeric' });
  const shortId = `${me.id.slice(0, 8).toUpperCase()}…`;

  return (
    <div>
      <div className="mb-6">
        <h1 className="text-2xl font-bold text-slate-900">Profile &amp; Settings</h1>
        <p className="mt-1 text-sm text-slate-500">Manage your personal account credentials and developer API access.</p>
      </div>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        {/* ================= Personal Information ================= */}
        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <h2 className="mb-4 flex items-center gap-2 text-sm font-semibold text-slate-900">
            <UserCircleIcon width={16} height={16} className="text-indigo-600" /> Personal Information
          </h2>

          <AvatarUploader email={me.email} initialAvatarUrl={me.avatarUrl} />

          <dl className="mt-5 space-y-4 text-sm">
            <div>
              <dt className="text-slate-500">Email Address</dt>
              <dd className="mt-1 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-slate-700">{me.email}</dd>
            </div>
            <div>
              <dt className="text-slate-500">Member Since</dt>
              <dd className="mt-1 font-medium text-slate-900">{memberSince}</dd>
            </div>
            <div>
              <dt className="text-slate-500">Active Rentals</dt>
              <dd className="mt-1 font-medium text-slate-900">
                {activeCount} / {me.rentalLimit}
              </dd>
            </div>
          </dl>

          <p className="mt-4 text-xs text-slate-400">
            Name and phone number aren&apos;t collected by DiceSMS today — the account only needs an email, a
            password, and (optionally) a photo.
          </p>
        </div>

        <div className="space-y-4">
          {/* ================= Account & Developer API ================= */}
          <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
            <h2 className="mb-4 flex items-center gap-2 text-sm font-semibold text-slate-900">
              <KeyIcon width={16} height={16} className="text-indigo-600" /> Account &amp; Developer API
            </h2>

            <div className="mb-4 grid grid-cols-2 gap-4 rounded-lg bg-slate-50 p-3 text-sm">
              <div>
                <p className="text-xs uppercase tracking-wide text-slate-400">Account ID</p>
                <p className="mt-0.5 font-mono font-medium text-slate-900">{shortId}</p>
              </div>
              <div>
                <p className="text-xs uppercase tracking-wide text-slate-400">Member Since</p>
                <p className="mt-0.5 font-medium text-slate-900">{memberSince}</p>
              </div>
            </div>

            <ApiKeyPanel initialHasKey={me.hasApiKey} />

            <div className="mt-4">
              <p className="flex items-center gap-1.5 text-sm font-medium text-slate-700">
                <LinkIcon width={14} height={14} /> Instant SMS Webhook URL
              </p>
              <div className="mt-1.5 flex items-center gap-2">
                <input
                  disabled
                  placeholder="https://your-server.com/webhooks/sms"
                  className="w-full cursor-not-allowed rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-sm text-slate-400"
                />
                <span className="shrink-0 whitespace-nowrap rounded-full bg-slate-100 px-2.5 py-1 text-[11px] font-medium text-slate-500">
                  Coming Soon
                </span>
              </div>
              <p className="mt-1.5 text-xs text-slate-400">
                Push notifications for incoming SMS aren&apos;t wired up yet — poll the dashboard or the API for now.
              </p>
            </div>
          </div>

          {/* ================= Security & Authentication ================= */}
          <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
            <h2 className="mb-4 flex items-center gap-2 text-sm font-semibold text-slate-900">
              <LockIcon width={16} height={16} className="text-indigo-600" /> Security &amp; Authentication
            </h2>
            <dl className="space-y-4 text-sm">
              <div>
                <dt className="text-slate-500">Email verification</dt>
                <dd className="mt-1">
                  <span
                    className={`rounded-full px-2 py-0.5 text-xs font-medium ${
                      me.emailVerified ? 'bg-emerald-50 text-emerald-600' : 'bg-slate-100 text-slate-500'
                    }`}
                  >
                    {me.emailVerified ? 'Verified' : 'Unverified — check your inbox for a verification link'}
                  </span>
                </dd>
              </div>
              <TwoFactorPanel initialEnabled={me.twoFactorEnabled} />
            </dl>
          </div>
        </div>
      </div>

      <div className="mt-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
        <h2 className="mb-3 text-sm font-semibold text-slate-900">Danger Zone</h2>
        <DeleteAccountPanel />
      </div>

      <p className="mt-4 text-center text-xs text-slate-400">
        Referral program details live on your{' '}
        <Link href="/referrals" className="font-medium text-indigo-600 hover:underline">
          Referrals page
        </Link>
        .
      </p>
    </div>
  );
}
