'use client';

import { useEffect } from 'react';
import { useRentalsPolling, useRentalsStore } from '@/stores/rentalsStore';

export function ActiveRentalsBadge() {
  const count = useRentalsStore((s) => s.rentals.filter((r) => r.status === 'WAITING').length);
  useRentalsPolling();

  useEffect(() => {
    useRentalsStore.getState().refresh();
  }, []);

  if (!count) return null;

  return (
    <span className="ml-auto rounded-full bg-indigo-500 px-1.5 py-0.5 text-[10px] font-semibold leading-none text-white">
      {count}
    </span>
  );
}
