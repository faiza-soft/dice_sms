'use client';

import { useEffect, useMemo, useState } from 'react';
import { Modal } from '@/components/Modal';
import { ServiceAvatar } from '@/components/marketing/ServiceAvatar';
import { ChevronDownIcon, PlusIcon, SearchIcon, StarIcon } from '@/components/icons';
import { formatPrice, type CountryOption, type ServiceOption } from '@/lib/dashboardFormat';
import { useRentalsStore } from '@/stores/rentalsStore';
import { useWalletStore } from '@/stores/walletStore';

// Real catalog lookups only — a bookmark whose service isn't in the real
// catalog simply doesn't render, rather than showing a shortcut to nothing.
const BOOKMARK_MATCHES: { label: string; keywords: string[] }[] = [
  { label: 'Telegram', keywords: ['telegram'] },
  { label: 'WhatsApp', keywords: ['whatsapp'] },
  { label: 'Google / Gmail', keywords: ['google', 'gmail'] },
  { label: 'OpenAI / ChatGPT', keywords: ['openai', 'chatgpt'] },
];

// Short-term has exactly one real duration (the service's own rentMinutes —
// no fixed-day short packages exist). Long-term is billed one day at a time
// with no fixed-length packages either (see LtrBillingCron) — these four
// pills are visual shortcuts into long-term mode, not distinct priced
// products; picking any of them means "long term", same as the tab above.
const LONG_TERM_DURATIONS = ['3 Days', '7 Days', '14 Days', '30 Days'];

export function RentNumberButton({ services }: { services: ServiceOption[] }) {
  const [modalOpen, setModalOpen] = useState(false);
  const [term, setTerm] = useState<'short' | 'long'>('short');
  const [longDuration, setLongDuration] = useState(LONG_TERM_DURATIONS[0]);
  const [query, setQuery] = useState('');
  const [selectedCode, setSelectedCode] = useState(services[0]?.code ?? '');
  const [websiteOpen, setWebsiteOpen] = useState(false);
  const [countries, setCountries] = useState<CountryOption[]>([]);
  const [selectedCountry, setSelectedCountry] = useState('');
  const [renting, setRenting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const balanceCents = useWalletStore((s) => s.balanceCents);

  const bookmarkServices = useMemo(
    () =>
      BOOKMARK_MATCHES.map(({ label, keywords }) => ({
        label,
        service: services.find((s) =>
          keywords.some((k) => s.name.toLowerCase().includes(k)),
        ),
      })).filter((b) => b.service),
    [services],
  );

  // Real country options for the currently-selected service, when the
  // provider that would fulfil it actually supports choosing one (see
  // GET /services/:code/countries — resolves to [] rather than a guess for
  // every provider that doesn't, so the dropdown below simply doesn't
  // render in that case instead of showing a fake choice).
  useEffect(() => {
    setSelectedCountry('');
    if (!selectedCode) {
      setCountries([]);
      return;
    }
    let cancelled = false;
    fetch(`/api/services/${selectedCode}/countries`, { cache: 'no-store' })
      .then((res) => (res.ok ? res.json() : []))
      .then((data: CountryOption[]) => {
        if (!cancelled) setCountries(Array.isArray(data) ? data : []);
      })
      .catch(() => {
        if (!cancelled) setCountries([]);
      });
    return () => {
      cancelled = true;
    };
  }, [selectedCode]);

  // Long Term only ever lists services that actually have LTR pricing —
  // switching the term filters the list instead of showing every service
  // and then failing (or silently charging the wrong price) for ones that
  // don't support it.
  const eligibleServices = useMemo(
    () => (term === 'long' ? services.filter((s) => !!s.ltrDailyPriceCents) : services),
    [services, term],
  );

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return eligibleServices;
    return eligibleServices.filter((s) => s.name.toLowerCase().includes(q));
  }, [eligibleServices, query]);

  const selectedService = eligibleServices.find((s) => s.code === selectedCode) ?? eligibleServices[0];
  const activeLtr = term === 'long' && !!selectedService?.ltrDailyPriceCents;
  const unitPriceCents = activeLtr ? selectedService!.ltrDailyPriceCents! : selectedService?.priceCents;
  const selectedCountryEntry = countries.find((c) => c.code === selectedCountry);
  const shortDurationLabel = `${selectedService?.rentMinutes ?? 20} minutes`;

  function handleTermChange(next: 'short' | 'long') {
    setTerm(next);
    setError(null);
    // The currently-selected service may not be in the new term's list
    // (e.g. it has no LTR pricing) — fall back to the first eligible one
    // rather than leaving a stale, now-invalid selection.
    const nextList = next === 'long' ? services.filter((s) => !!s.ltrDailyPriceCents) : services;
    if (!nextList.some((s) => s.code === selectedCode)) {
      setSelectedCode(nextList[0]?.code ?? '');
    }
  }

  function handleDurationChange(label: string) {
    if (label === shortDurationLabel) {
      handleTermChange('short');
    } else {
      setLongDuration(label);
      handleTermChange('long');
    }
  }

  async function handleRent(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setRenting(true);
    try {
      const res = await fetch('/api/rentals', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          serviceCode: selectedCode,
          ...(activeLtr && { isLtr: true }),
          ...(selectedCountry && { countryCode: selectedCountry }),
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.message ?? 'Could not rent a number right now.');
        return;
      }
      setModalOpen(false);
      useRentalsStore.getState().refresh();
    } finally {
      setRenting(false);
    }
  }

  return (
    <>
      <button
        onClick={() => {
          setModalOpen(true);
          setTerm('short');
          setLongDuration(LONG_TERM_DURATIONS[0]);
          setWebsiteOpen(false);
          setQuery('');
          setError(null);
        }}
        className="flex items-center gap-1.5 rounded-lg bg-indigo-600 px-4 py-2 text-sm font-medium text-white hover:bg-indigo-500"
      >
        <PlusIcon width={16} height={16} /> Rent Number
      </button>

      {modalOpen && (
        <Modal
          title="Get a Verification Number"
          subtitle="Rent a private virtual number for instant SMS verification."
          onClose={() => setModalOpen(false)}
          maxWidthClassName="max-w-xl"
        >
          <form onSubmit={handleRent} className="space-y-4">
            <div className="flex items-center justify-between gap-3">
              <label className="text-sm font-medium text-slate-700">Select Service / Application</label>
              <div className="flex shrink-0 rounded-lg border border-slate-200 p-0.5 text-sm font-medium">
                <button
                  type="button"
                  onClick={() => handleTermChange('short')}
                  className={`rounded-md px-3 py-1.5 transition-colors ${
                    term === 'short' ? 'bg-indigo-600 text-white' : 'text-slate-500 hover:text-slate-700'
                  }`}
                >
                  Short Term Rental
                </button>
                <button
                  type="button"
                  onClick={() => handleTermChange('long')}
                  className={`rounded-md px-3 py-1.5 transition-colors ${
                    term === 'long' ? 'bg-indigo-600 text-white' : 'text-slate-500 hover:text-slate-700'
                  }`}
                >
                  Long Term Rental
                </button>
              </div>
            </div>

            <div className="flex flex-wrap gap-2">
              {[shortDurationLabel, ...LONG_TERM_DURATIONS].map((label) => {
                const active = term === 'short' ? label === shortDurationLabel : label === longDuration;
                return (
                  <button
                    key={label}
                    type="button"
                    onClick={() => handleDurationChange(label)}
                    className={`rounded-full border px-3 py-1.5 text-xs font-medium transition-colors ${
                      active ? 'border-indigo-500 bg-indigo-50 text-indigo-600' : 'border-slate-200 text-slate-600 hover:border-slate-300'
                    }`}
                  >
                    {label}
                  </button>
                );
              })}
            </div>

            {bookmarkServices.length > 0 && (
              <div>
                <p className="mb-1.5 flex items-center gap-1.5 text-xs font-medium text-slate-500">
                  <StarIcon width={13} height={13} className="text-amber-400" /> BookMark
                </p>
                <div className="flex flex-wrap gap-2">
                  {bookmarkServices.map(({ label, service }) => (
                    <button
                      key={label}
                      type="button"
                      onClick={() => setSelectedCode(service!.code)}
                      className={`rounded-lg border px-3 py-1.5 text-xs font-medium transition-colors ${
                        selectedCode === service!.code
                          ? 'border-indigo-500 bg-indigo-50 text-indigo-600'
                          : 'border-slate-200 text-slate-600 hover:border-slate-300'
                      }`}
                    >
                      {label}
                    </button>
                  ))}
                </div>
              </div>
            )}

            <div>
              <label className="mb-1.5 block text-sm font-medium text-slate-700">Select Website</label>
              <button
                type="button"
                onClick={() => setWebsiteOpen((v) => !v)}
                className="flex w-full items-center gap-2 rounded-lg border border-slate-200 px-3 py-2 text-left"
              >
                {selectedService ? (
                  <>
                    <ServiceAvatar name={selectedService.name} code={selectedService.code} size={26} />
                    <span className="flex-1 truncate text-sm font-medium text-slate-900">{selectedService.name}</span>
                  </>
                ) : (
                  <span className="flex-1 text-sm text-slate-400">Select a service</span>
                )}
                <ChevronDownIcon
                  width={16}
                  height={16}
                  className={`shrink-0 text-slate-400 transition-transform ${websiteOpen ? 'rotate-180' : ''}`}
                />
              </button>

              {websiteOpen && (
                <div className="mt-2 rounded-lg border border-slate-200 p-2">
                  <div className="relative mb-2">
                    <SearchIcon width={15} height={15} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                    <input
                      value={query}
                      onChange={(e) => setQuery(e.target.value)}
                      placeholder="Search a service..."
                      className="w-full rounded-lg border border-slate-200 bg-slate-50 py-2 pl-9 pr-3 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-indigo-500/30"
                    />
                  </div>
                  <div className="max-h-56 space-y-1 overflow-y-auto pr-1">
                    {filtered.map((s) => {
                      const selected = s.code === selectedCode;
                      return (
                        <button
                          key={s.code}
                          type="button"
                          onClick={() => {
                            setSelectedCode(s.code);
                            setWebsiteOpen(false);
                          }}
                          className={`flex w-full items-center gap-2 rounded-lg px-2 py-2 text-left transition-colors ${
                            selected ? 'bg-indigo-50 ring-1 ring-indigo-500' : 'hover:bg-slate-50'
                          }`}
                        >
                          <span
                            className={`flex h-4 w-4 shrink-0 items-center justify-center rounded border ${
                              selected ? 'border-indigo-600 bg-indigo-600' : 'border-slate-300'
                            }`}
                          >
                            {selected && <span className="h-1.5 w-1.5 rounded-sm bg-white" />}
                          </span>
                          <ServiceAvatar name={s.name} code={s.code} size={26} />
                          <span className="flex min-w-0 flex-1 flex-col">
                            <span className="truncate text-sm font-medium text-slate-900">{s.name}</span>
                            <span className="text-xs text-slate-500">
                              {formatPrice(term === 'long' ? s.ltrDailyPriceCents! : s.priceCents)}
                              {term === 'long' ? '/day' : ''}
                            </span>
                          </span>
                        </button>
                      );
                    })}
                    {filtered.length === 0 && (
                      <p className="py-6 text-center text-sm text-slate-400">
                        {eligibleServices.length === 0
                          ? 'No services currently offer long-term rentals.'
                          : `No services match "${query}".`}
                      </p>
                    )}
                  </div>
                </div>
              )}
            </div>

            {countries.length > 0 && (
              <div>
                <label className="mb-1.5 block text-sm font-medium text-slate-700">Select Country</label>
                <select
                  value={selectedCountry}
                  onChange={(e) => setSelectedCountry(e.target.value)}
                  className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-indigo-500/30"
                >
                  <option value="">Provider default</option>
                  {countries.map((c) => (
                    <option key={c.code} value={c.code}>
                      {c.name}
                      {c.availableCount !== undefined ? ` (${c.availableCount} available)` : ''}
                    </option>
                  ))}
                </select>
              </div>
            )}

            {error && <p className="text-sm text-rose-600">{error}</p>}

            <div className="space-y-1.5 rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 text-sm">
              <div className="flex justify-between">
                <span className="text-slate-500">Service:</span>
                <span className="font-medium text-slate-900">{selectedService?.name ?? '—'}</span>
              </div>
              {selectedCountryEntry && (
                <div className="flex justify-between border-t border-slate-200 pt-1.5">
                  <span className="text-slate-500">Region:</span>
                  <span className="font-medium text-slate-900">{selectedCountryEntry.name}</span>
                </div>
              )}
              {selectedCountryEntry?.availableCount !== undefined && (
                <div className="flex justify-between border-t border-slate-200 pt-1.5">
                  <span className="text-slate-500">Available Stock:</span>
                  <span className="font-medium text-emerald-600">{selectedCountryEntry.availableCount} numbers online</span>
                </div>
              )}
              <div className="flex justify-between border-t border-slate-200 pt-1.5">
                <span className="text-slate-500">{activeLtr ? 'Price / day:' : 'Total Rental Cost:'}</span>
                <span className="font-semibold text-indigo-600">
                  {unitPriceCents !== undefined ? formatPrice(unitPriceCents) : '—'}
                </span>
              </div>
            </div>

            <div className="flex items-center justify-between text-xs">
              <span className="text-slate-400">
                Available Balance: {balanceCents !== null ? formatPrice(balanceCents) : '—'}
              </span>
              {!activeLtr && selectedService && (
                <span className="font-medium text-emerald-600">
                  Auto-refunds if no SMS received in {selectedService.rentMinutes}m
                </span>
              )}
            </div>

            <div className="flex gap-2 border-t border-slate-100 pt-4">
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="flex-1 rounded-lg border border-slate-200 py-2.5 text-sm font-medium text-slate-700 hover:bg-slate-50"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={renting || !selectedCode}
                className="flex flex-1 items-center justify-center gap-1.5 rounded-lg bg-indigo-600 py-2.5 text-sm font-medium text-white hover:bg-indigo-500 disabled:opacity-50"
              >
                {renting
                  ? 'Renting…'
                  : unitPriceCents !== undefined
                    ? `Get Number (${formatPrice(unitPriceCents)}${activeLtr ? '/day' : ''})`
                    : 'Get Number'}
              </button>
            </div>
          </form>
        </Modal>
      )}
    </>
  );
}
