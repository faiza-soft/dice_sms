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
  tw: 'Messaging & Social',
  dc: 'Messaging & Social',
  sc: 'Messaging & Social',
  tt: 'Messaging & Social',
  li: 'Messaging & Social',
  rd: 'Messaging & Social',
  pt: 'Messaging & Social',
  paypal: 'Banking & Crypto',
  vm: 'Banking & Crypto',
  cb: 'Banking & Crypto',
  bn: 'Banking & Crypto',
  ca: 'Banking & Crypto',
  st: 'Banking & Crypto',
  go: 'Tech & Email',
  gm: 'Tech & Email',
  ms: 'Tech & Email',
  ap: 'Tech & Email',
  yh: 'Tech & Email',
  ol: 'Tech & Email',
  db: 'Tech & Email',
  craigslist: 'Shopping & Marketplace',
  az: 'Shopping & Marketplace',
  wm: 'Shopping & Marketplace',
  eb: 'Shopping & Marketplace',
  et: 'Shopping & Marketplace',
  ae: 'Shopping & Marketplace',
  ub: 'Shopping & Marketplace',
  ab: 'Shopping & Marketplace',
  dd: 'Shopping & Marketplace',
  nf: 'Entertainment',
  sp: 'Entertainment',
  sm: 'Entertainment',
  tc: 'Entertainment',
  sl: 'Tech & Email',
  zm: 'Tech & Email',
  shp: 'Shopping & Marketplace',
  ly: 'Shopping & Marketplace',
};

export function categoryFor(code: string): string {
  return CATEGORY_MAP[code] ?? 'Other';
}
