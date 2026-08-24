'use client';

import { useCallback, useEffect, useState } from 'react';

interface ServiceOption {
  code: string;
  name: string;
  priceCents: number;
}

interface Rental {
  id: string;
  serviceName: string;
  phoneNumber: string;
  code: string | null;
  status: 'WAITING' | 'RECEIVED' | 'CANCELLED' | 'EXPIRED' | 'FINISHED';
  costCents: number;
  expiresAt: string;
}

const POLL_MS = 3000;
const CORE_API_URL_PUBLIC = process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:3000';

function formatPrice(cents: number) {
  return `$${(cents / 100).toFixed(2)}`;
}

const STATUS_STYLES: Record<Rental['status'], string> = {
  WAITING: 'bg-yellow-500/20 text-yellow-300',
  RECEIVED: 'bg-green-500/20 text-green-300',
  CANCELLED: 'bg-white/10 text-white/50',
  EXPIRED: 'bg-white/10 text-white/50',
  FINISHED: 'bg-blue-500/20 text-blue-300',
};

export function DashboardClient() {
  const [services, setServices] = useState<ServiceOption[]>([]);
  const [selectedCode, setSelectedCode] = useState('');
  const [rentals, setRentals] = useState<Rental[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [renting, setRenting] = useState(false);

  useEffect(() => {
    fetch(`${CORE_API_URL_PUBLIC}/services`)
      .then((res) => res.json())
      .then((data: ServiceOption[]) => {
        setServices(data);
        if (data.length > 0) setSelectedCode(data[0].code);
      })
      .catch(() => setError('Could not load the service catalog.'));
  }, []);

  const refreshRentals = useCallback(async () => {
    const res = await fetch('/api/rentals', { cache: 'no-store' });
    if (res.ok) setRentals(await res.json());
  }, []);

  useEffect(() => {
    refreshRentals();
    const interval = setInterval(refreshRentals, POLL_MS);
    return () => clearInterval(interval);
  }, [refreshRentals]);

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
      await refreshRentals();
    } finally {
      setRenting(false);
    }
  }

  async function handleCancel(id: string) {
    await fetch(`/api/rentals/${id}/cancel`, { method: 'POST' });
    await refreshRentals();
  }

  const selectedService = services.find((s) => s.code === selectedCode);
  const activeRentals = rentals.filter((r) => r.status === 'WAITING');

  return (
    <div className="grid md:grid-cols-[320px_1fr] gap-8">
      <form onSubmit={handleRent} className="space-y-4">
        <div>
          <label className="block text-sm mb-1">Service</label>
          <select
            value={selectedCode}
            onChange={(e) => setSelectedCode(e.target.value)}
            className="w-full rounded border border-white/20 bg-transparent px-3 py-2"
          >
            {services.map((s) => (
              <option key={s.code} value={s.code} className="bg-black">
                {s.name} — {formatPrice(s.priceCents)}
              </option>
            ))}
          </select>
        </div>
        {selectedService && (
          <p className="text-sm text-white/60">Renting cost: {formatPrice(selectedService.priceCents)}</p>
        )}
        {error && <p className="text-red-400 text-sm">{error}</p>}
        <button
          type="submit"
          disabled={renting || !selectedCode}
          className="w-full rounded bg-white text-black py-2 font-medium disabled:opacity-50"
        >
          {renting ? 'Renting…' : 'Rent Number'}
        </button>
      </form>

      <div>
        <h2 className="text-lg font-semibold mb-3">Rented Numbers</h2>
        {activeRentals.length === 0 ? (
          <p className="text-white/50 text-sm">Select a service to rent a number.</p>
        ) : (
          <table className="w-full text-sm">
            <thead className="text-left text-white/50">
              <tr>
                <th className="pb-2">Service</th>
                <th className="pb-2">Phone</th>
                <th className="pb-2">Code</th>
                <th className="pb-2">Cost</th>
                <th className="pb-2">Status</th>
                <th className="pb-2" />
              </tr>
            </thead>
            <tbody>
              {activeRentals.map((r) => (
                <tr key={r.id} className="border-t border-white/10">
                  <td className="py-2">{r.serviceName}</td>
                  <td className="py-2">+{r.phoneNumber}</td>
                  <td className="py-2">{r.code ?? '…'}</td>
                  <td className="py-2">{formatPrice(r.costCents)}</td>
                  <td className="py-2">
                    <span className={`rounded px-2 py-0.5 text-xs ${STATUS_STYLES[r.status]}`}>{r.status}</span>
                  </td>
                  <td className="py-2 text-right">
                    <button onClick={() => handleCancel(r.id)} className="underline text-white/60">
                      Cancel
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </div>
  );
}
