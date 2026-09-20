'use client';

import { useState } from 'react';
import { DashboardPageHeader } from './DashboardPageHeader';
import { GlobeIcon, SimCardIcon } from './icons';

interface EsimCountry {
  code: string;
  name: string;
  carriers: string;
  speed: string;
  bestValue?: boolean;
}

interface EsimPlan {
  id: string;
  dataLabel: string;
  days: number;
  priceCents: number;
  note: string;
}

// Hand-picked placeholder catalog for this design preview only — no eSIM
// provider is wired up yet (see EsimPage's own comment). Every number here
// is illustrative, not a real quoted rate from any supplier.
const PLACEHOLDER_COUNTRIES: EsimCountry[] = [
  { code: 'US', name: 'United States', carriers: 'T-Mobile / AT&T', speed: '5G', bestValue: true },
  { code: 'GB', name: 'United Kingdom', carriers: 'Vodafone / EE', speed: '5G', bestValue: true },
  { code: 'EU', name: 'European Union', carriers: 'Orange / Deutsche Telekom', speed: '5G / 4G LTE' },
  { code: 'JP', name: 'Japan', carriers: 'SoftBank / Docomo', speed: '5G', bestValue: true },
  { code: 'AU', name: 'Australia', carriers: 'Telstra / Optus', speed: '4G LTE' },
  { code: 'CA', name: 'Canada', carriers: 'Rogers / Bell', speed: '5G' },
];

const PLACEHOLDER_PLANS: EsimPlan[] = [
  { id: '5gb', dataLabel: '5 GB', days: 7, priceCents: 450, note: 'Best for short trips' },
  { id: '10gb', dataLabel: '10 GB', days: 15, priceCents: 820, note: 'Most popular choice' },
  { id: '20gb', dataLabel: '20 GB', days: 30, priceCents: 1490, note: 'For heavy users' },
  { id: 'unlimited', dataLabel: 'Unlimited', days: 30, priceCents: 2950, note: 'Unrestricted high speed' },
];

function formatUsd(cents: number): string {
  return `$${(cents / 100).toFixed(2)}`;
}

/**
 * eSIM Mobile Data — DESIGN PREVIEW ONLY. Sidebar links here with an amber
 * "Preview" badge (see Sidebar.tsx) and the CTA below is disabled rather
 * than firing a fake purchase, because no eSIM provider is integrated into
 * the backend yet. All countries/plans/prices are hardcoded placeholders,
 * not real supplier data — replace with a real page-level fetch (see
 * rentals/page.tsx for the pattern this app already uses) once a provider
 * account exists.
 */
export function EsimClient() {
  const [selectedCountry, setSelectedCountry] = useState(PLACEHOLDER_COUNTRIES[0]);
  const [selectedPlan, setSelectedPlan] = useState(PLACEHOLDER_PLANS[1]);

  return (
    <div className="flex h-full flex-col">
      <DashboardPageHeader
        title="eSIM Mobile Data"
        subtitle="Rent virtual eSIM profiles with instant provisioning. Select a location, data plan, and activate in seconds."
        className="mb-5"
        action={
          <span className="whitespace-nowrap rounded-full border border-amber-500/30 bg-amber-500/10 px-3 py-1 text-xs font-medium text-amber-600 dark:text-amber-400">
            Design preview
          </span>
        }
      />

      <div className="grid flex-1 grid-cols-1 items-start gap-6 lg:grid-cols-[1fr_360px]">
        {/* Left column — selection */}
        <div className="space-y-6">
          <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900">
            <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">1. Choose Country or Region</h2>
            <p className="mt-0.5 text-sm text-slate-500 dark:text-slate-400">Local carrier profiles with native speeds and optimal routing.</p>

            <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2">
              {PLACEHOLDER_COUNTRIES.map((country) => {
                const active = country.code === selectedCountry.code;
                return (
                  <button
                    key={country.code}
                    type="button"
                    onClick={() => setSelectedCountry(country)}
                    className={`flex items-start gap-3 rounded-xl border p-3.5 text-left transition-colors ${
                      active
                        ? 'border-indigo-500 bg-indigo-50 dark:bg-indigo-500/10'
                        : 'border-slate-200 hover:border-slate-300 dark:border-slate-700 dark:hover:border-slate-600'
                    }`}
                  >
                    <span
                      className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-lg ${
                        active ? 'bg-indigo-600 text-white' : 'bg-slate-100 text-slate-500 dark:bg-slate-800 dark:text-slate-400'
                      }`}
                    >
                      <GlobeIcon width={18} height={18} />
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="flex flex-wrap items-center gap-1.5">
                        <span className="font-semibold text-slate-900 dark:text-slate-100">{country.name}</span>
                        {country.bestValue && (
                          <span className="rounded-full bg-emerald-500/15 px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-emerald-600 dark:text-emerald-400">
                            Best Value
                          </span>
                        )}
                      </span>
                      <span className="mt-0.5 block text-xs text-slate-500 dark:text-slate-400">
                        {country.carriers} &middot; {country.speed}
                      </span>
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900">
            <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">2. Select Data Allowance</h2>
            <p className="mt-0.5 text-sm text-slate-500 dark:text-slate-400">Unused plans are refundable before provisioning.</p>

            <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-4">
              {PLACEHOLDER_PLANS.map((plan) => {
                const active = plan.id === selectedPlan.id;
                return (
                  <button
                    key={plan.id}
                    type="button"
                    onClick={() => setSelectedPlan(plan)}
                    className={`rounded-xl border p-3.5 text-left transition-colors ${
                      active
                        ? 'border-indigo-500 bg-indigo-50 dark:bg-indigo-500/10'
                        : 'border-slate-200 hover:border-slate-300 dark:border-slate-700 dark:hover:border-slate-600'
                    }`}
                  >
                    <p className="text-sm font-semibold text-slate-900 dark:text-slate-100">{plan.dataLabel}</p>
                    <p className="text-xs text-slate-500 dark:text-slate-400">{plan.days} Days</p>
                    <p className="mt-2 text-lg font-bold text-indigo-600 dark:text-indigo-400">{formatUsd(plan.priceCents)}</p>
                    <p className="mt-1 text-xs text-slate-400 dark:text-slate-500">{plan.note}</p>
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        {/* Right column — summary */}
        <div className="sticky top-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900">
          <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">eSIM Summary</h2>

          <div className="mt-4 space-y-1.5 rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 text-sm dark:border-slate-700 dark:bg-slate-800">
            <div className="mb-2 flex items-center justify-between">
              <span className="flex items-center gap-1.5 font-semibold text-slate-900 dark:text-slate-100">
                <SimCardIcon width={15} height={15} /> Selected Profile
              </span>
              <span className="rounded-full bg-emerald-500/15 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-emerald-600 dark:text-emerald-400">
                Active Preview
              </span>
            </div>
            <div className="flex justify-between gap-3">
              <span className="text-slate-500 dark:text-slate-400">Country:</span>
              <span className="font-medium text-slate-900 dark:text-slate-100">{selectedCountry.name}</span>
            </div>
            <div className="flex justify-between gap-3 border-t border-slate-200 pt-1.5 dark:border-slate-700">
              <span className="text-slate-500 dark:text-slate-400">Carrier Network:</span>
              <span className="font-medium text-slate-900 dark:text-slate-100">{selectedCountry.carriers}</span>
            </div>
            <div className="flex justify-between gap-3 border-t border-slate-200 pt-1.5 dark:border-slate-700">
              <span className="text-slate-500 dark:text-slate-400">Speed Capability:</span>
              <span className="font-medium text-slate-900 dark:text-slate-100">{selectedCountry.speed}</span>
            </div>
          </div>

          <div className="mt-4 space-y-2 text-sm">
            <div className="flex justify-between">
              <span className="text-slate-500 dark:text-slate-400">
                {selectedPlan.dataLabel} / {selectedPlan.days} Days Base Rate
              </span>
              <span className="font-medium text-slate-900 dark:text-slate-100">{formatUsd(selectedPlan.priceCents)}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-500 dark:text-slate-400">Virtual Setup Fee</span>
              <span className="font-medium text-slate-900 dark:text-slate-100">$0.00</span>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-500 dark:text-slate-400">Carrier Network Taxes</span>
              <span className="font-medium text-slate-900 dark:text-slate-100">$0.00</span>
            </div>
          </div>

          <div className="mt-4 flex items-center justify-between border-t border-slate-200 pt-4 dark:border-slate-800">
            <span className="text-sm font-semibold text-slate-900 dark:text-slate-100">Total Due</span>
            <span className="text-xl font-bold text-indigo-600 dark:text-indigo-400">{formatUsd(selectedPlan.priceCents)}</span>
          </div>

          <p className="mt-3 rounded-lg bg-slate-50 px-3 py-2 text-xs text-slate-500 dark:bg-slate-800 dark:text-slate-400">
            This is a design preview — no eSIM provider is connected yet, so nothing here can actually be purchased.
          </p>

          <button
            type="button"
            disabled
            title="eSIM rentals aren't live yet — this page is a design preview"
            className="mt-4 flex w-full items-center justify-center gap-1.5 rounded-lg bg-indigo-600 py-2.5 text-sm font-medium text-white disabled:cursor-not-allowed disabled:opacity-50"
          >
            Coming Soon
          </button>
        </div>
      </div>
    </div>
  );
}
