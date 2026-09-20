'use client';

import { useState } from 'react';
import { PlusIcon } from '@/components/icons';
import type { ServiceOption } from '@/lib/dashboardFormat';
import { RentNumberModal } from './RentNumberModal';

/**
 * Dashboard header's own "Rent Number" trigger — the actual form lives in
 * RentNumberModal, which this just opens/closes (and, via `autoOpen`, can
 * open itself automatically on mount for a `?service=` deep link, e.g.
 * arriving here right after logging in from a Pricing page card).
 */
export function RentNumberButton({
  services,
  initialServiceCode,
  autoOpen,
}: {
  services: ServiceOption[];
  initialServiceCode?: string;
  autoOpen?: boolean;
}) {
  const [modalOpen, setModalOpen] = useState(!!autoOpen);

  return (
    <>
      <button
        onClick={() => setModalOpen(true)}
        className="flex items-center gap-1.5 rounded-lg bg-indigo-600 px-4 py-2 text-sm font-medium text-white hover:bg-indigo-500"
      >
        <PlusIcon width={16} height={16} /> Rent Number
      </button>

      {modalOpen && (
        <RentNumberModal services={services} initialServiceCode={initialServiceCode} onClose={() => setModalOpen(false)} />
      )}
    </>
  );
}
