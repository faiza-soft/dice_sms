/**
 * Recognizable per-service marks for the services actually in the catalog.
 * These are hand-drawn simplified glyphs (not traced/copied logo files) used
 * purely to identify which real, rentable service each option is for — the
 * same nominative use every number-rental competitor's site relies on (see
 * the reference image itself). Anything not in this map — a future service
 * added before its icon is — falls back to a plain colored initial so a new
 * catalog entry never renders broken.
 */
function WhatsAppMark() {
  return (
    <svg viewBox="0 0 24 24" width="60%" height="60%" fill="white">
      <path d="M12 2a9.9 9.9 0 0 0-8.5 15L2 22l5.2-1.4A9.9 9.9 0 1 0 12 2Zm0 1.8a8.1 8.1 0 0 1 6.9 12.4l-.2.4.9 3.3-3.4-.9-.4.2A8.1 8.1 0 1 1 12 3.8Zm-3 3.6c-.3 0-.6.1-.9.5-.3.4-1.1 1-1.1 2.5s1.1 2.9 1.3 3.1c.2.2 2.1 3.4 5.2 4.6 2.6 1 3.1.8 3.7.7.6-.1 1.9-.8 2.1-1.5.3-.7.3-1.4.2-1.5-.1-.1-.3-.2-.6-.4-.3-.2-1.9-.9-2.2-1-.3-.1-.5-.2-.7.2-.2.3-.8 1-1 1.2-.2.2-.4.2-.7.1-.3-.2-1.3-.5-2.5-1.6-.9-.8-1.6-1.9-1.7-2.2-.2-.3 0-.5.1-.6l.5-.6c.1-.2.2-.3.3-.5.1-.2 0-.4 0-.5-.1-.2-.7-1.8-1-2.4-.2-.6-.5-.5-.7-.5h-.6Z" />
    </svg>
  );
}
function TelegramMark() {
  return (
    <svg viewBox="0 0 24 24" width="62%" height="62%" fill="white">
      <path d="m21 4-3 16c-.1.5-.6.8-1.1.6l-4.9-2.3-2.4 2.3c-.2.2-.5.3-.8.2-.3-.1-.5-.4-.5-.7l.4-4.3L17 7.4c.3-.2 0-.4-.3-.2L8.5 12.4 4 10.9c-.5-.2-.5-.9 0-1.1L20.2 3.3c.5-.2 1 .2.8 .7Z" />
    </svg>
  );
}
function FacebookMark() {
  return (
    <svg viewBox="0 0 24 24" width="55%" height="55%" fill="white">
      <path d="M14 21v-7.5h2.5l.4-3H14V8.4c0-.9.2-1.5 1.5-1.5H17V4.2C16.7 4.1 15.8 4 14.6 4 12.3 4 10.7 5.4 10.7 8.1v2.4H8.2v3h2.5V21h3.3Z" />
    </svg>
  );
}
function PayPalMark() {
  return (
    <svg viewBox="0 0 24 24" width="60%" height="60%" fill="white">
      <path d="M8.5 6h5.4c2.6 0 4.1 1.3 3.8 3.6-.4 2.8-2.3 4.4-5.1 4.4h-1.7c-.4 0-.7.3-.8.7l-.7 4.3c0 .2-.2.4-.4.4H6.7c-.3 0-.5-.2-.4-.5L8 6.5c.1-.3.3-.5.5-.5Zm5.1 2.2h-2l-.6 3.7h1.6c1.4 0 2.4-.6 2.6-2.1.1-1-.5-1.6-1.6-1.6Z" />
    </svg>
  );
}
function GoogleMark() {
  return (
    <svg viewBox="0 0 24 24" width="60%" height="60%">
      <path fill="#4285F4" d="M21.6 12.3c0-.7-.1-1.4-.2-2H12v3.8h5.4a4.6 4.6 0 0 1-2 3v2.5h3.2c1.9-1.8 3-4.3 3-7.3Z" />
      <path fill="#34A853" d="M12 22c2.7 0 5-.9 6.6-2.4l-3.2-2.5c-.9.6-2 1-3.4 1-2.6 0-4.8-1.8-5.6-4.1H3.1v2.6A10 10 0 0 0 12 22Z" />
      <path fill="#FBBC05" d="M6.4 14c-.2-.6-.3-1.3-.3-2s.1-1.4.3-2V7.4H3.1a10 10 0 0 0 0 9.2L6.4 14Z" />
      <path fill="#EA4335" d="M12 5.9c1.5 0 2.8.5 3.8 1.5l2.8-2.8C16.9 2.9 14.7 2 12 2A10 10 0 0 0 3.1 7.4l3.3 2.6C7.2 7.7 9.4 5.9 12 5.9Z" />
    </svg>
  );
}
function CraigslistMark() {
  return (
    <span className="font-bold text-white" style={{ fontSize: '0.8em' }}>
      cl
    </span>
  );
}
function InstagramMark() {
  return (
    <svg viewBox="0 0 24 24" width="58%" height="58%" fill="none" stroke="white" strokeWidth="1.8">
      <rect x="3" y="3" width="18" height="18" rx="5" />
      <circle cx="12" cy="12" r="4" />
      <circle cx="17.2" cy="6.8" r="1" fill="white" stroke="none" />
    </svg>
  );
}
function GmailMark() {
  return (
    <svg viewBox="0 0 24 24" width="62%" height="62%" fill="white">
      <path d="M3 6.5A1.5 1.5 0 0 1 4.5 5h15A1.5 1.5 0 0 1 21 6.5v11a1.5 1.5 0 0 1-1.5 1.5h-15A1.5 1.5 0 0 1 3 17.5v-11Zm2 .3v.4l7 5.2 7-5.2v-.4l-7 4.9-7-4.9Z" />
    </svg>
  );
}
function AmazonMark() {
  return (
    <svg viewBox="0 0 24 24" width="60%" height="60%" fill="none" stroke="white" strokeWidth="1.8" strokeLinecap="round">
      <path d="M5 15.5c3 2 11 2.3 14.5-.3" />
      <path d="M17.5 14c1.2-.2 2.3.5 2.3.5s-.2 1.6-1.3 2.4" />
      <path d="M9 10V7.5a3 3 0 0 1 6 0V10" />
      <rect x="8" y="10" width="8" height="6" rx="1.2" />
    </svg>
  );
}
function WalmartMark() {
  return (
    <svg viewBox="0 0 24 24" width="65%" height="65%" fill="white">
      <path d="M12 3v18M4 7l16 10M20 7 4 17M2 12h20M6 4l12 16M18 4 6 20" strokeWidth="2" stroke="white" strokeLinecap="round" fill="none" />
    </svg>
  );
}
function VenmoMark() {
  return (
    <svg viewBox="0 0 24 24" width="55%" height="55%" fill="white">
      <path d="M17 4c.9 1.5 1.3 3 1.3 4.9 0 5.1-4.4 11.7-7.9 16.4H5.9L3 5.2 8.6 4.6l1.5 12c1.9-3.1 3.5-6.9 3.5-9.7 0-1.5-.3-2.6-.7-3.5L17 4Z" transform="translate(0 -1)" />
    </svg>
  );
}

const LOGO_MAP: Record<string, { render: () => React.ReactElement; bg: string }> = {
  wa: { render: WhatsAppMark, bg: 'bg-[#25D366]' },
  tg: { render: TelegramMark, bg: 'bg-[#229ED9]' },
  fb: { render: FacebookMark, bg: 'bg-[#1877F2]' },
  paypal: { render: PayPalMark, bg: 'bg-[#0070BA]' },
  go: { render: GoogleMark, bg: 'bg-white border border-slate-200' },
  craigslist: { render: CraigslistMark, bg: 'bg-[#7B1FA2]' },
  ig: { render: InstagramMark, bg: 'bg-gradient-to-br from-[#F58529] via-[#DD2A7B] to-[#8134AF]' },
  gm: { render: GmailMark, bg: 'bg-[#EA4335]' },
  az: { render: AmazonMark, bg: 'bg-[#131921]' },
  wm: { render: WalmartMark, bg: 'bg-[#0071CE]' },
  vm: { render: VenmoMark, bg: 'bg-[#3D95CE]' },
};

const FALLBACK_PALETTE = [
  'bg-gradient-to-br from-cyan-500 to-blue-600',
  'bg-gradient-to-br from-violet-500 to-fuchsia-600',
  'bg-gradient-to-br from-emerald-500 to-teal-600',
  'bg-gradient-to-br from-amber-500 to-orange-600',
  'bg-gradient-to-br from-rose-500 to-pink-600',
  'bg-gradient-to-br from-indigo-500 to-blue-600',
];
function fallbackColorFor(code: string): string {
  let hash = 0;
  for (let i = 0; i < code.length; i++) hash = (hash * 31 + code.charCodeAt(i)) >>> 0;
  return FALLBACK_PALETTE[hash % FALLBACK_PALETTE.length];
}

export function ServiceAvatar({ name, code, size = 36 }: { name: string; code: string; size?: number }) {
  const logo = LOGO_MAP[code];
  return (
    <span
      aria-hidden="true"
      className={`flex shrink-0 items-center justify-center rounded-xl font-semibold text-white ${logo ? logo.bg : fallbackColorFor(code)}`}
      style={{ width: size, height: size, fontSize: size * 0.42 }}
    >
      {logo ? logo.render() : name.charAt(0).toUpperCase()}
    </span>
  );
}
