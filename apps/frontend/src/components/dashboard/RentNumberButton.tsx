'use client';

import { useState } from 'react';
import { PlusIcon, XIcon } from '@/components/icons';
import { formatPrice, type ServiceOption } from '@/lib/dashboardFormat';
import { useRentalsStore } from '@/stores/rentalsStore';

export function RentNumberButton({ services }: { services: ServiceOption[] }) {
  const [modalOpen, setModalOpen] = useState(false);
  const [selectedCode, setSelectedCode] = useState(services[0]?.code ?? '');
  const [renting, setRenting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleRent(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setRenting(true);
    try {
      const res = await fetch('/api/rentals', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ serviceCode: selectedCode }),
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

  return (
    <>
      <button
        onClick={() => setModalOpen(true)}
        className="flex items-center gap-1.5 rounded-lg bg-indigo-600 px-4 py-2 text-sm font-medium text-white hover:bg-indigo-500"
      >
        <PlusIcon width={16} height={16} /> Rent Number
      </button>

      {modalOpen && (
        <div className="fixed inset-0 z-30 flex items-center justify-center bg-slate-900/40 p-4">
          <div className="w-full max-w-sm rounded-2xl bg-white p-5 shadow-xl">
            <div className="mb-4 flex items-center justify-between">
              <h2 className="text-sm font-semibold text-slate-900">Rent a Number</h2>
              <button onClick={() => setModalOpen(false)} className="text-slate-400 hover:text-slate-700">
                <XIcon width={18} height={18} />
              </button>
            </div>
            <form onSubmit={handleRent} className="space-y-4">
              <div>
                <label className="mb-1 block text-sm text-slate-600">Service</label>
                <select
                  value={selectedCode}
                  onChange={(e) => setSelectedCode(e.target.value)}
                  className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900"
                >
                  {services.map((s) => (
                    <option key={s.code} value={s.code}>
                      {s.name} — {formatPrice(s.priceCents)}
                    </option>
                  ))}
                </select>
              </div>
              {selectedService && (
                <p className="text-sm text-slate-500">Renting cost: {formatPrice(selectedService.priceCents)}</p>
              )}
              {error && <p className="text-sm text-rose-600">{error}</p>}
              <button
                type="submit"
                disabled={renting || !selectedCode}
                className="w-full rounded-lg bg-indigo-600 py-2 font-medium text-white hover:bg-indigo-500 disabled:opacity-50"
              >
                {renting ? 'Renting…' : 'Rent Number'}
              </button>
            </form>
          </div>
        </div>
      )}
    </>
  );
}
