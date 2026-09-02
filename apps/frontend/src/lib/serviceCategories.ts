// Simple local categorization (not a DB field — the Service model has no
// category column) so the pricing page's filter tabs have something real to
// filter by, built only from services that actually exist in the catalog.
// Shared between the homepage preview grid and the full /pricing page so
// they never drift apart. Extend this map as new services are added;
// anything unmapped falls into "Other" rather than silently disappearing.
const CATEGORY_MAP: Record<string, string> = {
  wa: 'Messaging & Social',
  tg: 'Messaging & Social',
  fb: 'Messaging & Social',
  ig: 'Messaging & Social',
  paypal: 'Banking & Crypto',
  vm: 'Banking & Crypto',
  go: 'Tech & Email',
  gm: 'Tech & Email',
  craigslist: 'Shopping & Marketplace',
  az: 'Shopping & Marketplace',
  wm: 'Shopping & Marketplace',
};

export function categoryFor(code: string): string {
  return CATEGORY_MAP[code] ?? 'Other';
}
