/**
 * Per-service marks, resolved in three tiers so a service always renders
 * something recognizable and a new catalog entry never renders broken:
 *
 *  1. Real brand marks from `simple-icons` (CC0), baked into
 *     `serviceIcons.generated.ts` for the services our catalog lists —
 *     official path + official brand colour. Regenerate with
 *     `npm run gen:service-icons` after adding a service.
 *  2. The hand-drawn simplified glyphs below (not traced/copied logo files) —
 *     kept as a fallback because simple-icons periodically removes major
 *     consumer brands at the brand owner's request (Amazon, LinkedIn,
 *     Microsoft, Slack are already gone), and this is the same nominative use
 *     every number-rental competitor's site relies on.
 *  3. A plain coloured initial.
 */
import { SERVICE_ICONS, serviceIconKey } from '@/lib/serviceIcons.generated';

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
function TwitterXMark() {
  return (
    <svg viewBox="0 0 24 24" width="55%" height="55%" fill="white">
      <path d="M4 4h4.2l4 5.5L16.8 4H20l-6.2 8.2L20 20h-4.2l-4.3-5.9L6.9 20H3.7l6.6-8.6L4 4Z" />
    </svg>
  );
}
function DiscordMark() {
  return (
    <svg viewBox="0 0 24 24" width="62%" height="62%" fill="white">
      <path d="M18.5 6.5c-1.3-.6-2.6-1-4-1.3l-.3.6a12 12 0 0 1 3.4 1.7c-2.9-1.4-6.4-1.4-9.3 0a10 10 0 0 1 3.4-1.7l-.3-.6c-1.4.3-2.7.7-4 1.3C5 9.8 4.3 13 4.6 16.2c1.5 1.1 3 1.8 4.4 2.2l.6-1c-.8-.3-1.5-.6-2.2-1.1.2-.1.4-.3.5-.4 3.9 1.8 7.9 1.8 11.7 0l.5.4c-.7.5-1.4.8-2.2 1.1l.6 1c1.4-.4 2.9-1.1 4.4-2.2.4-3.6-.6-6.7-3.4-9.7ZM9.7 14.2c-.9 0-1.6-.8-1.6-1.8s.7-1.8 1.6-1.8 1.6.8 1.6 1.8-.7 1.8-1.6 1.8Zm5.6 0c-.9 0-1.6-.8-1.6-1.8s.7-1.8 1.6-1.8 1.6.8 1.6 1.8-.7 1.8-1.6 1.8Z" />
    </svg>
  );
}
function LinkedInMark() {
  return (
    <svg viewBox="0 0 24 24" width="58%" height="58%" fill="white">
      <rect x="3.5" y="9" width="3.2" height="10.5" rx="0.4" />
      <circle cx="5.1" cy="5.3" r="1.9" />
      <path d="M10.3 9h3v1.6c.6-1 1.7-1.8 3.3-1.8 3 0 3.9 1.8 3.9 4.7v6H17.3v-5.4c0-1.4-.5-2.4-1.8-2.4-1 0-1.6.7-1.9 1.3-.1.3-.1.6-.1.9v5.6h-3.2V9Z" />
    </svg>
  );
}
function UberMark() {
  return (
    <span className="font-extrabold tracking-tight text-white" style={{ fontSize: '0.7em' }}>
      Uber
    </span>
  );
}
function MicrosoftMark() {
  return (
    <svg viewBox="0 0 24 24" width="55%" height="55%">
      <rect x="3" y="3" width="8.2" height="8.2" fill="#F25022" />
      <rect x="12.3" y="3" width="8.2" height="8.2" fill="#7FBA00" />
      <rect x="3" y="12.3" width="8.2" height="8.2" fill="#00A4EF" />
      <rect x="12.3" y="12.3" width="8.2" height="8.2" fill="#FFB900" />
    </svg>
  );
}
function AppleMark() {
  return (
    <svg viewBox="0 0 24 24" width="52%" height="52%" fill="white">
      <path d="M16.4 12.6c0-2.5 2-3.7 2.1-3.8-1.1-1.7-2.9-1.9-3.5-1.9-1.5-.2-2.9.9-3.7.9-.8 0-2-.9-3.2-.8-1.7 0-3.2 1-4.1 2.5-1.7 3-.4 7.5 1.2 10 .8 1.2 1.8 2.6 3 2.5 1.2 0 1.7-.8 3.2-.8s1.9.8 3.2.8c1.3 0 2.2-1.2 3-2.4.9-1.4 1.3-2.7 1.3-2.8-.1 0-2.5-1-2.5-3.8ZM13.9 5c.7-.8 1.1-2 1-3.1-1 0-2.2.7-2.9 1.5-.6.7-1.1 1.9-1 3 1.1.1 2.2-.6 2.9-1.4Z" />
    </svg>
  );
}
function NetflixMark() {
  return (
    <svg viewBox="0 0 24 24" width="50%" height="50%" fill="white">
      <path d="M6 2v20l4-1.2V9.5l4 11.2 4-1V2h-3.3v11.4L10.8 2H6Z" />
    </svg>
  );
}
function SpotifyMark() {
  return (
    <svg viewBox="0 0 24 24" width="62%" height="62%" fill="none" stroke="white" strokeWidth="1.8" strokeLinecap="round">
      <circle cx="12" cy="12" r="9" strokeWidth="1.6" />
      <path d="M7 10c3.5-1 7-.7 10 1M7.3 13c2.8-.8 5.7-.5 8 .8M7.6 16c2.2-.6 4.5-.4 6.2.6" />
    </svg>
  );
}
function SteamMark() {
  return (
    <svg viewBox="0 0 24 24" width="62%" height="62%" fill="none" stroke="white" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
      <circle cx="12" cy="12" r="9" strokeWidth="1.4" />
      <circle cx="15.5" cy="8.5" r="2.3" />
      <circle cx="9" cy="14.5" r="1.6" />
      <path d="m10.3 13.4 3-3.2" />
    </svg>
  );
}
function TwitchMark() {
  return (
    <svg viewBox="0 0 24 24" width="58%" height="58%" fill="white">
      <path d="M5 3 3.5 6.8v12.6H8V22l2.9-2.6H14L20.5 13V3H5Zm13.7 9.2-2.9 2.6h-3l-2.6 2.4v-2.4H6.7V4.9h12v7.3Z" />
      <path d="M15.9 7h1.6v4.2h-1.6V7Zm-4.3 0h1.6v4.2h-1.6V7Z" />
    </svg>
  );
}
function SlackMark() {
  return (
    <svg viewBox="0 0 24 24" width="58%" height="58%">
      <path fill="#36C5F0" d="M9.5 2a2.2 2.2 0 0 0 0 4.4h2.2V4.2A2.2 2.2 0 0 0 9.5 2Zm0 5.9H4a2.2 2.2 0 1 0 0 4.3h5.5a2.2 2.2 0 1 0 0-4.3Z" />
      <path fill="#2EB67D" d="M22 9.5a2.2 2.2 0 0 0-4.4 0v2.2H20a2.2 2.2 0 0 0 2-2.2Zm-5.9 0V4a2.2 2.2 0 1 0-4.3 0v5.5a2.2 2.2 0 1 0 4.3 0Z" />
      <path fill="#ECB22E" d="M14.5 22a2.2 2.2 0 0 0 0-4.4h-2.2v2.2a2.2 2.2 0 0 0 2.2 2.2Zm0-5.9H20a2.2 2.2 0 1 0 0-4.3h-5.5a2.2 2.2 0 1 0 0 4.3Z" />
      <path fill="#E01E5A" d="M2 14.5a2.2 2.2 0 1 0 4.4 0v-2.2H4.2A2.2 2.2 0 0 0 2 14.5Zm5.9 0V20a2.2 2.2 0 1 0 4.3 0v-5.5a2.2 2.2 0 1 0-4.3 0Z" />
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
  tw: { render: TwitterXMark, bg: 'bg-black' },
  dc: { render: DiscordMark, bg: 'bg-[#5865F2]' },
  li: { render: LinkedInMark, bg: 'bg-[#0A66C2]' },
  ub: { render: UberMark, bg: 'bg-black' },
  ms: { render: MicrosoftMark, bg: 'bg-white border border-slate-200' },
  ap: { render: AppleMark, bg: 'bg-[#1d1d1f]' },
  nf: { render: NetflixMark, bg: 'bg-[#E50914]' },
  sp: { render: SpotifyMark, bg: 'bg-[#1DB954]' },
  sm: { render: SteamMark, bg: 'bg-[#1B2838]' },
  tc: { render: TwitchMark, bg: 'bg-[#9146FF]' },
  sl: { render: SlackMark, bg: 'bg-white border border-slate-200' },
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

/** True when a brand colour is too pale to sit on the white avatar tile. */
function isTooPale(hex: string): boolean {
  const n = parseInt(hex, 16);
  const r = (n >> 16) & 0xff;
  const g = (n >> 8) & 0xff;
  const b = n & 0xff;
  // Rec. 709 relative luminance, 0–1.
  return (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255 > 0.8;
}

export function ServiceAvatar({ name, code, size = 36 }: { name: string; code: string; size?: number }) {
  const brand =
    SERVICE_ICONS[serviceIconKey(name)] ?? (code ? SERVICE_ICONS[serviceIconKey(code)] : undefined);

  if (brand) {
    return (
      <span
        aria-hidden="true"
        className="flex shrink-0 items-center justify-center rounded-xl border border-slate-200 bg-white"
        style={{ width: size, height: size }}
      >
        <svg viewBox="0 0 24 24" width="58%" height="58%" fill={isTooPale(brand.hex) ? '#0f172a' : `#${brand.hex}`}>
          <path d={brand.path} />
        </svg>
      </span>
    );
  }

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
