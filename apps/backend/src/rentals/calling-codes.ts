/**
 * Same real calling-code prefix list the frontend uses to guess a country
 * from a phone number (apps/frontend/src/lib/phoneCountry.ts) — mirrored
 * here so the Rentals page's "Country" filter can do the equivalent
 * `phoneNumber.startsWith(prefix)` match server-side, across full history
 * rather than just the current page.
 */
export const CALLING_CODES: [prefix: string, name: string][] = [
  ['1', 'US/CA'],
  ['44', 'UK'],
  ['91', 'India'],
  ['234', 'Nigeria'],
  ['62', 'Indonesia'],
  ['63', 'Philippines'],
  ['7', 'Russia/KZ'],
  ['48', 'Poland'],
  ['84', 'Vietnam'],
  ['33', 'France'],
  ['49', 'Germany'],
  ['34', 'Spain'],
  ['55', 'Brazil'],
  ['86', 'China'],
  ['966', 'Saudi Arabia'],
  ['880', 'Bangladesh'],
];

const KNOWN_PREFIXES = new Set(CALLING_CODES.map(([prefix]) => prefix));

export function isKnownCallingCodePrefix(value: string): boolean {
  return KNOWN_PREFIXES.has(value);
}
