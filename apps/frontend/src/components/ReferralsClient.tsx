'use client';

import { useEffect, useRef, useState } from 'react';
import { usePathname, useRouter } from 'next/navigation';
import { CopyIcon, TrendingUpIcon, UsersIcon, WalletIcon } from './icons';
import { TablePagination } from './TablePagination';
import { DashboardPageHeader } from './DashboardPageHeader';
import { SearchInput } from './SearchInput';
import { LoadingOverlay } from './LoadingOverlay';
import { formatPrice } from '@/lib/format';

export interface ReferralsMe {
  referralCode: string;
  referredCount: number;
  totalReferralEarningsCents: number;
}

interface ReferralRow {
  email: string;
  joinedAt: string;
  rentalsDone: number;
  status: 'verified' | 'active';
  commissionEarnedCents: number;
}

interface ReferralHistory {
  items: ReferralRow[];
  total: number;
  page: number;
  limit: number;
  pageCount: number;
  successfulReferrals: number;
}

const EMPTY_HISTORY: ReferralHistory = { items: [], total: 0, page: 1, limit: 20, pageCount: 1, successfulReferrals: 0 };

const STATUS_STYLES: Record<ReferralRow['status'], { dot: string; text: string; label: string }> = {
  verified: { dot: 'bg-emerald-500', text: 'text-emerald-600', label: 'Verified' },
  active: { dot: 'bg-sky-500', text: 'text-sky-600', label: 'Active' },
};

export function ReferralsClient({
  initialMe: me,
  initialHistory,
}: {
  initialMe: ReferralsMe | null;
  initialHistory: ReferralHistory;
}) {
  const router = useRouter();
  const pathname = usePathname();

  const [origin, setOrigin] = useState('');
  const [copied, setCopied] = useState<'link' | 'code' | null>(null);

  useEffect(() => {
    setOrigin(window.location.origin);
  }, []);

  const link = me ? `${origin}/signup?ref=${me.referralCode}` : '';

  function handleCopy(what: 'link' | 'code') {
    const value = what === 'link' ? link : me?.referralCode;
    if (!value) return;
    navigator.clipboard?.writeText(value).then(() => {
      setCopied(what);
      setTimeout(() => setCopied((current) => (current === what ? null : current)), 1500);
    });
  }

  const [history, setHistory] = useState<ReferralHistory>(initialHistory);
  const [page, setPage] = useState(initialHistory.page);
  const [limit, setLimit] = useState(initialHistory.limit);
  const [searchInput, setSearchInput] = useState('');
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(false);

  function syncUrl(next: { page?: number; limit?: number; search?: string }) {
    const merged = { page: next.page ?? page, limit: next.limit ?? limit, search: next.search ?? search };
    const params = new URLSearchParams();
    if (merged.page !== 1) params.set('page', String(merged.page));
    if (merged.limit !== 10) params.set('limit', String(merged.limit));
    if (merged.search) params.set('search', merged.search);
    const qs = params.toString();
    router.replace(qs ? `${pathname}?${qs}` : pathname, { scroll: false });
  }

  function refetch(overrides: { page?: number; limit?: number; search?: string } = {}) {
    const params = new URLSearchParams({ page: String(overrides.page ?? page), limit: String(overrides.limit ?? limit) });
    const s = overrides.search ?? search;
    if (s) params.set('search', s);
    setLoading(true);
    return fetch(`/api/referrals?${params.toString()}`, { cache: 'no-store' })
      .then((res) => (res.ok ? res.json() : null))
      .then((data: ReferralHistory | null) => {
        if (data) setHistory(data);
      })
      .catch(() => {
        // transient network error — keep whatever was last on screen
      })
      .finally(() => setLoading(false));
  }

  const isFirstRun = useRef(true);
  useEffect(() => {
    if (isFirstRun.current) {
      isFirstRun.current = false;
      return;
    }
    refetch();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [page, limit, search]);

  function handlePageChange(nextPage: number) {
    setPage(nextPage);
    syncUrl({ page: nextPage });
  }

  function handlePageSizeChange(size: number) {
    setLimit(size);
    setPage(1);
    syncUrl({ limit: size, page: 1 });
  }

  function handleSearchSubmit(e: React.FormEvent) {
    e.preventDefault();
    setSearch(searchInput);
    setPage(1);
    syncUrl({ search: searchInput, page: 1 });
  }

  function handleClearSearch() {
    setSearchInput('');
    setSearch('');
    setPage(1);
    syncUrl({ search: '', page: 1 });
  }

  const safeHistory = history ?? EMPTY_HISTORY;

  return (
    <div className="flex h-full flex-col">
      <DashboardPageHeader
        title="Referrals"
        subtitle="Invite users and earn a 5% commission on rentals they complete within 40 days of signing up."
      />

      <div className="mb-6 flex shrink-0 flex-wrap items-center justify-between gap-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
        <div>
          <span className="inline-block rounded-full bg-indigo-50 px-2.5 py-1 text-[11px] font-semibold uppercase tracking-wide text-indigo-600">
            5% Commission · $1,000 cap · 40-day window
          </span>
          <h2 className="mt-2 text-base font-semibold text-slate-900">Your Personal Referral Link</h2>
          <p className="mt-1 text-xs text-slate-500">
            Share this link — anyone who signs up through it and rents a number credits you automatically.
          </p>
          {/* The code on its own, for when the link isn't practical: it can be
              read out or sent in a message, and typed into the signup form's
              referral field. */}
          <p className="mt-3 flex items-center gap-2 text-xs text-slate-500">
            Or share just your code:
            <span className="rounded-md border border-slate-200 bg-slate-50 px-2 py-1 font-mono text-sm font-semibold tracking-wider text-slate-900">
              {me?.referralCode ?? '—'}
            </span>
            <button
              onClick={() => handleCopy('code')}
              className="flex items-center gap-1 font-medium text-indigo-600 hover:underline"
            >
              <CopyIcon width={12} height={12} /> {copied === 'code' ? 'Copied' : 'Copy'}
            </button>
          </p>
        </div>
        <div className="flex items-center gap-2">
          <input
            readOnly
            value={link || '—'}
            className="w-64 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-sm text-slate-700 sm:w-80"
          />
          <button
            onClick={() => handleCopy('link')}
            className="flex shrink-0 items-center gap-1.5 rounded-lg bg-indigo-600 px-3.5 py-2 text-sm font-medium text-white hover:bg-indigo-500"
          >
            <CopyIcon width={14} height={14} /> {copied === 'link' ? 'Copied' : 'Copy Link'}
          </button>
        </div>
      </div>

      <div className="mb-6 grid shrink-0 grid-cols-1 gap-4 sm:grid-cols-3">
        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <div className="flex items-start justify-between">
            <p className="text-sm text-slate-500">Referral Earnings</p>
            <span className="rounded-lg bg-emerald-50 p-2 text-emerald-600">
              <WalletIcon />
            </span>
          </div>
          <p className="mt-3 text-3xl font-bold text-slate-900">{me ? formatPrice(me.totalReferralEarningsCents) : '—'}</p>
          <p className="mt-1 text-xs text-emerald-600">Withdrawable to balance</p>
        </div>
        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <div className="flex items-start justify-between">
            <p className="text-sm text-slate-500">Total Referrals</p>
            <span className="rounded-lg bg-indigo-50 p-2 text-indigo-600">
              <UsersIcon />
            </span>
          </div>
          <p className="mt-3 text-3xl font-bold text-slate-900">{me?.referredCount ?? '—'}</p>
          <p className="mt-1 text-xs text-slate-400">Users registered via your link</p>
        </div>
        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <div className="flex items-start justify-between">
            <p className="text-sm text-slate-500">Successful Referrals</p>
            <span className="rounded-lg bg-indigo-50 p-2 text-indigo-600">
              <TrendingUpIcon />
            </span>
          </div>
          <p className="mt-3 text-3xl font-bold text-slate-900">{safeHistory.successfulReferrals}</p>
          <p className="mt-1 text-xs text-slate-400">
            {me?.referredCount ? `${Math.round((safeHistory.successfulReferrals / me.referredCount) * 100)}% of referrals paid` : 'Active paying customers'}
          </p>
        </div>
      </div>

      <div className="flex min-h-0 flex-1 flex-col rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
        <div className="mb-4 flex shrink-0 flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-sm font-semibold text-slate-900">Referral History & Affiliates</h2>
            <p className="text-xs text-slate-500">Track individuals registered with your invitation link.</p>
          </div>
          <SearchInput
            value={searchInput}
            onChange={setSearchInput}
            onSubmit={handleSearchSubmit}
            onClear={handleClearSearch}
            placeholder="Search by email..."
            className="w-56"
          />
        </div>

        <div className="relative min-h-0 flex-1 overflow-y-auto overflow-x-auto">
          {loading && <LoadingOverlay />}
          <table className="w-full min-w-[720px] text-sm">
            <thead className="sticky top-0 z-10 bg-white text-left text-xs uppercase tracking-wide text-slate-400">
              <tr>
                <th className="pb-2 font-medium">User</th>
                <th className="pb-2 font-medium">Joined Date</th>
                <th className="pb-2 font-medium">Rentals Done</th>
                <th className="pb-2 font-medium">Status</th>
                <th className="pb-2 text-right font-medium">Commission Earned</th>
              </tr>
            </thead>
            <tbody>
              {safeHistory.items.map((r) => {
                const s = STATUS_STYLES[r.status];
                return (
                  <tr key={r.email} className="border-t border-slate-100">
                    <td className="py-3 font-medium text-slate-900">{r.email}</td>
                    <td className="py-3 text-slate-500">
                      <span suppressHydrationWarning>{new Date(r.joinedAt).toLocaleDateString()}</span>
                    </td>
                    <td className="py-3 text-slate-600">{r.rentalsDone} rentals</td>
                    <td className="py-3">
                      <span className={`inline-flex items-center gap-1.5 font-medium ${s.text}`}>
                        <span className={`h-1.5 w-1.5 rounded-full ${s.dot}`} />
                        {s.label}
                      </span>
                    </td>
                    <td className="py-3 text-right font-semibold text-emerald-600">+{formatPrice(r.commissionEarnedCents)}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
          {safeHistory.items.length === 0 && !loading && (
            <p className="py-8 text-center text-sm text-slate-400">No referrals yet — share your link to get started.</p>
          )}
        </div>

        <div className="mt-3 shrink-0">
          <TablePagination
            page={safeHistory.page}
            pageCount={safeHistory.pageCount}
            totalItems={safeHistory.total}
            onPageChange={handlePageChange}
            pageSize={limit}
            onPageSizeChange={handlePageSizeChange}
          />
        </div>
      </div>
    </div>
  );
}
