import { EsimClient } from '@/components/EsimClient';

/**
 * Design preview only, per explicit instruction — no eSIM provider is
 * integrated yet, so this page renders EsimClient's hardcoded placeholder
 * countries/plans instead of fetching anything real. Swap in a real
 * page-level data fetch (mirroring rentals/page.tsx) once a provider exists.
 */
export default function EsimPage() {
  return <EsimClient />;
}
