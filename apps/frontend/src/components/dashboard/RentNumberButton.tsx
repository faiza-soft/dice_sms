'use client';

import { useEffect, useState } from 'react';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { PlusIcon } from '@/components/icons';
import type { ServiceOption } from '@/lib/dashboardFormat';
import { RentNumberModal } from './RentNumberModal';

/**
 * Dashboard header's own "Rent Number" trigger — the actual form lives in
 * RentNumberModal, which this just opens/closes (and, via `autoOpen`, can
 * open itself automatically on mount for a `?service=` deep link, e.g.
 * arriving here right after logging in from a Pricing page card).
 *
 * The deep-link's service only ever applies to that one auto-opened
 * instance — captured into its own state once on mount, not read from
 * `initialServiceCode` again afterward. Previously a manual "Rent Number"
 * click (or reopening after closing) kept replaying the same stale
 * preselected service, because the `?service=` URL param never went away:
 * `initialServiceCode` is a prop derived from that param, so every render
 * of this already-mounted component kept seeing it and every modal open
 * (auto or manual) got it. The param is also stripped from the URL right
 * after mount, so a page refresh doesn't re-trigger the auto-open either.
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
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const [modalOpen, setModalOpen] = useState(!!autoOpen);
  const [deepLinkServiceCode, setDeepLinkServiceCode] = useState(autoOpen ? initialServiceCode : undefined);

  useEffect(() => {
    if (!autoOpen) return;
    const next = new URLSearchParams(searchParams.toString());
    next.delete('service');
    const query = next.toString();
    router.replace(query ? `${pathname}?${query}` : pathname);
    // Intentionally once-on-mount only — this consumes the deep link
    // exactly once, not on every searchParams/pathname identity change.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  function openManually() {
    setDeepLinkServiceCode(undefined);
    setModalOpen(true);
  }

  return (
    <>
      <button
        onClick={openManually}
        className="flex items-center gap-1.5 rounded-lg bg-indigo-600 px-4 py-2 text-sm font-medium text-white hover:bg-indigo-500"
      >
        <PlusIcon width={16} height={16} /> Rent Number
      </button>

      {modalOpen && (
        <RentNumberModal services={services} initialServiceCode={deepLinkServiceCode} onClose={() => setModalOpen(false)} />
      )}
    </>
  );
}
