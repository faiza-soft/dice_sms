const PALETTE = [
  'from-cyan-500 to-blue-600',
  'from-violet-500 to-fuchsia-600',
  'from-emerald-500 to-teal-600',
  'from-amber-500 to-orange-600',
  'from-rose-500 to-pink-600',
  'from-indigo-500 to-blue-600',
];

/** Deterministic palette pick from a service's code — same service always gets the same color, no state needed. */
function colorFor(code: string): string {
  let hash = 0;
  for (let i = 0; i < code.length; i++) hash = (hash * 31 + code.charCodeAt(i)) >>> 0;
  return PALETTE[hash % PALETTE.length];
}

/**
 * A colored initial badge standing in for a per-service icon — we don't
 * have (or want to ship) actual third-party brand logos for every service
 * in the catalog, so this reads as "a service" without claiming to be an
 * official WhatsApp/Telegram/etc. mark.
 */
export function ServiceAvatar({ name, code, size = 36 }: { name: string; code: string; size?: number }) {
  return (
    <span
      aria-hidden="true"
      className={`flex shrink-0 items-center justify-center rounded-xl bg-gradient-to-br font-semibold text-white ${colorFor(code)}`}
      style={{ width: size, height: size, fontSize: size * 0.42 }}
    >
      {name.charAt(0).toUpperCase()}
    </span>
  );
}
