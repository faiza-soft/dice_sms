'use client';

import { useMemo, useState } from 'react';
import { Modal } from '@/components/Modal';
import { ToggleSwitch } from '@/components/ToggleSwitch';
import { ChevronDownIcon, PlusIcon, SearchIcon } from '@/components/icons';
import { formatPrice, type ServiceOption } from '@/lib/dashboardFormat';
import { useRentalsStore } from '@/stores/rentalsStore';

export function RentNumberButton({ services }: { services: ServiceOption[] }) {
  const [modalOpen, setModalOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [selectedCode, setSelectedCode] = useState(services[0]?.code ?? '');
  const [advancedOpen, setAdvancedOpen] = useState(false);
  const [areaCode, setAreaCode] = useState('');
  const [carrier, setCarrier] = useState('');
  const [isLtr, setIsLtr] = useState(false);
  const [renting, setRenting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return services;
    return services.filter((s) => s.name.toLowerCase().includes(q));
  }, [services, query]);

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
          ...(areaCode.trim() && { areaCode: areaCode.trim() }),
          ...(carrier.trim() && { carrier: carrier.trim() }),
          ...(activeLtr && { isLtr: true }),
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

  const selectedService = services.find((s) => s.code === selectedCode);
  const activeLtr = isLtr && !!selectedService?.ltrDailyPriceCents;
  const unitPriceCents = activeLtr ? selectedService!.ltrDailyPriceCents! : selectedService?.priceCents;

  return (
    <>
      <button
        onClick={() => {
          setModalOpen(true);
          setQuery('');
          setIsLtr(false);
          setError(null);
        }}
        className="flex items-center gap-1.5 rounded-lg bg-indigo-600 px-4 py-2 text-sm font-medium text-white hover:bg-indigo-500"
      >
        <PlusIcon width={16} height={16} /> Rent Number
      </button>

      {modalOpen && (
        <Modal
          title="Get a Verification Number"
          subtitle="Pick a service — you're only charged once a code actually arrives."
          onClose={() => setModalOpen(false)}
          maxWidthClassName="max-w-xl"
        >
          <form onSubmit={handleRent} className="space-y-4">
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
                    onClick={() => {
                      setSelectedCode(s.code);
                      setIsLtr(false);
                    }}
                    className={`flex flex-col items-start gap-1 rounded-xl border px-3 py-2.5 text-left transition-colors ${
                      selected ? 'border-indigo-500 bg-indigo-50 ring-1 ring-indigo-500' : 'border-slate-200 hover:border-slate-300 hover:bg-slate-50'
                    }`}
                  >
                    <span className="text-sm font-medium text-slate-900">{s.name}</span>
                    <span className={`text-xs ${selected ? 'text-indigo-600' : 'text-slate-500'}`}>{formatPrice(s.priceCents)}</span>
                  </button>
                );
              })}
              {filtered.length === 0 && (
                <p className="col-span-full py-6 text-center text-sm text-slate-400">No services match &quot;{query}&quot;.</p>
              )}
            </div>

            <div>
              <button
                type="button"
                onClick={() => setAdvancedOpen((v) => !v)}
                className="flex items-center gap-1 text-xs font-medium text-slate-500 hover:text-slate-700"
              >
                <ChevronDownIcon width={13} height={13} className={`transition-transform ${advancedOpen ? 'rotate-180' : ''}`} />
                Advanced options
              </button>
              {advancedOpen && (
                <div className="mt-2 grid grid-cols-2 gap-3 rounded-lg bg-slate-50 p-3">
                  <div>
                    <label className="mb-1 block text-xs text-slate-600">Area code (optional)</label>
                    <input
                      value={areaCode}
                      onChange={(e) => setAreaCode(e.target.value)}
                      placeholder="e.g. 212"
                      className="w-full rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-sm text-slate-900"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs text-slate-600">Carrier (optional)</label>
                    <input
                      value={carrier}
                      onChange={(e) => setCarrier(e.target.value)}
                      placeholder="e.g. verizon"
                      className="w-full rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-sm text-slate-900"
                    />
                  </div>
                  <p className="col-span-2 text-xs text-slate-400">Support for these filters depends on the active provider.</p>
                  {!!selectedService?.ltrDailyPriceCents && (
                    <div className="col-span-2 flex items-center justify-between rounded-lg border border-slate-200 bg-white px-3 py-2">
                      <div className="pr-3">
                        <p className="text-xs font-medium text-slate-700">Long-term rental</p>
                        <p className="mt-0.5 text-[11px] text-slate-400">
                          Keeps this number active for repeat use — {formatPrice(selectedService.ltrDailyPriceCents)}/day, billed and auto-renewed daily until you turn it off.
                        </p>
                      </div>
                      <ToggleSwitch
                        checked={isLtr}
                        onChange={() => setIsLtr((v) => !v)}
                        label={isLtr ? 'Switch to short-term' : 'Switch to long-term'}
                      />
                    </div>
                  )}
                </div>
              )}
            </div>

            {error && <p className="text-sm text-rose-600">{error}</p>}

            <div className="flex items-center justify-between rounded-xl border border-slate-200 bg-slate-50 px-4 py-3">
              <div>
                <p className="text-xs text-slate-500">Selected service</p>
                <p className="text-sm font-medium text-slate-900">{selectedService?.name ?? '—'}</p>
              </div>
              <div className="text-right">
                <p className="text-xs text-slate-500">{activeLtr ? 'Price / day' : 'Price'}</p>
                <p className="text-sm font-semibold text-slate-900">{unitPriceCents !== undefined ? formatPrice(unitPriceCents) : '—'}</p>
              </div>
            </div>

            <button
              type="submit"
              disabled={renting || !selectedCode}
              className="w-full rounded-lg bg-indigo-600 py-2.5 font-medium text-white hover:bg-indigo-500 disabled:opacity-50"
            >
              {renting
                ? 'Renting…'
                : unitPriceCents !== undefined
                  ? `Rent for ${formatPrice(unitPriceCents)}${activeLtr ? '/day' : ''}`
                  : 'Rent Number'}
            </button>
          </form>
        </Modal>
      )}
    </>
  );
}
