/**
 * Telegram's own brand mark (the official silhouette — circle with the
 * paper plane cut out of it as negative space in a single path), not one
 * of icons.tsx's generic stroke icons — those are a single-color line set
 * meant to take `currentColor`; a brand logo needs its own fixed color to
 * stay recognizable, so it's kept separate rather than forced into that
 * shape.
 */
function TelegramLogo() {
  return (
    <svg viewBox="0 0 24 24" width="30" height="30" fill="#229ED9" aria-hidden="true">
      <path d="M11.944 0A12 12 0 0 0 0 12a12 12 0 0 0 12 12 12 12 0 0 0 12-12A12 12 0 0 0 12 0a12 12 0 0 0-.056 0zm4.962 7.224c.1-.002.321.023.465.14a.506.506 0 0 1 .171.325c.016.093.036.306.02.472-.18 1.898-.962 6.502-1.36 8.627-.168.9-.499 1.201-.82 1.23-.696.065-1.225-.46-1.9-.902-1.056-.693-1.653-1.124-2.678-1.8-1.185-.78-.417-1.21.258-1.91.177-.184 3.247-2.977 3.307-3.23.007-.032.014-.15-.056-.212s-.174-.041-.249-.024c-.106.024-1.793 1.14-5.061 3.345-.48.33-.913.49-1.302.48-.428-.008-1.252-.241-1.865-.44-.752-.245-1.349-.374-1.297-.789.027-.216.325-.437.893-.663 3.498-1.524 5.83-2.529 6.998-3.014 3.332-1.386 4.025-1.627 4.476-1.635z" />
    </svg>
  );
}

/**
 * Fixed chat-entry point for customer support (Plan: FloatingTelegramButton,
 * 2026-10-14) — shown on the marketing site and the logged-in app, not on
 * the admin panel (internal-only). Bottom-right, stacked directly above
 * Tawk.to's own launcher (added 2026-10-17, which sits at its default
 * bottom-right position) — bottom-32 leaves extra clearance above Tawk's
 * ~56px launcher, more breathing room than the original bottom-24.
 */
export function FloatingTelegramButton() {
  return (
    <a
      href="https://t.me/dicesmssupport"
      target="_blank"
      rel="noopener noreferrer"
      aria-label="Chat with us on Telegram"
      className="fixed bottom-32 right-6 z-50 flex h-14 w-14 items-center justify-center rounded-full bg-white shadow-lg shadow-black/20 transition-transform hover:scale-110 dark:shadow-black/50"
    >
      <TelegramLogo />
    </a>
  );
}
