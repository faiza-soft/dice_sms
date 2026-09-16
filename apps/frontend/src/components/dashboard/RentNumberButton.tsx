'use client';

import { useEffect, useMemo, useState } from 'react';
import { Modal } from '@/components/Modal';
import { ServiceAvatar } from '@/components/marketing/ServiceAvatar';
import { PlusIcon, SearchIcon } from '@/components/icons';
import { formatPrice, type CountryOption, type ServiceOption } from '@/lib/dashboardFormat';
import { useRentalsStore } from '@/stores/rentalsStore';
import { useWalletStore } from '@/stores/walletStore';

export function RentNumberButton({ services }: { services: ServiceOption[] }) {
  const [modalOpen, setModalOpen] = useState(false);
  const [term, setTerm] = useState<'short' | 'long'>('short');
  const [query, setQuery] = useState('');
  const [selectedCode, setSelectedCode] = useState(services[0]?.code ?? '');
  const [countries, setCountries] = useState<CountryOption[]>([]);
  const [selectedCountry, setSelectedCountry] = useState('');
  const [renting, setRenting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const balanceCents = useWalletStore((s) => s.balanceCents);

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
                  onClick={() => handleTermChange('long')}
                  className={`rounded-md px-3 py-1.5 transition-colors ${
                    term === 'long' ? 'bg-indigo-600 text-white' : 'text-slate-500 hover:text-slate-700'
                  }`}
                >
                  Long Term
                </button>
                <button
                  type="button"
                  onClick={() => handleTermChange('short')}
                  className={`rounded-md px-3 py-1.5 transition-colors ${
                    term === 'short' ? 'bg-indigo-600 text-white' : 'text-slate-500 hover:text-slate-700'
                  }`}
                >
                  Short Term
                </button>
              </div>
            </div>

            <div className="relative">
              <SearchIcon width={15} height={15} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
              <input
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search a service..."
                className="w-full rounded-lg border border-slate-200 bg-slate-50 py-2 pl-9 pr-3 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-indigo-500/30"
              />
            </div>

            <div className="grid max-h-64 grid-cols-2 gap-2 overflow-y-auto pr-1 sm:grid-cols-3">
              {filtered.map((s) => {
                const selected = s.code === selectedCode;
                return (
                  <button
                    key={s.code}
                    type="button"
                    onClick={() => setSelectedCode(s.code)}
                    className={`flex items-center gap-2 rounded-xl border px-3 py-2.5 text-left transition-colors ${
                      selected ? 'border-indigo-500 bg-indigo-50 ring-1 ring-indigo-500' : 'border-slate-200 hover:border-slate-300 hover:bg-slate-50'
                    }`}
                  >
                    <ServiceAvatar name={s.name} code={s.code} size={30} />
                    <span className="flex min-w-0 flex-col">
                      <span className="truncate text-sm font-medium text-slate-900">{s.name}</span>
                      <span className={`text-xs ${selected ? 'text-indigo-600' : 'text-slate-500'}`}>
                        {formatPrice(term === 'long' ? s.ltrDailyPriceCents! : s.priceCents)}
                        {term === 'long' ? '/day' : ''}
                      </span>
                    </span>
                  </button>
                );
              })}
              {filtered.length === 0 && (
                <p className="col-span-full py-6 text-center text-sm text-slate-400">
                  {eligibleServices.length === 0
                    ? 'No services currently offer long-term rentals.'
                    : `No services match "${query}".`}
                </p>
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
