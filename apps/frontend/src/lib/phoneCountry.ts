interface CountryInfo {
  name: string;
  flag: string;
}

/**
 * Small calling-code prefix map. Longer/more specific codes must come before
 * shorter ones that would otherwise match first (e.g. "1" would swallow every
 * NANP number before a hypothetical 3-digit code got a chance).
 */
const CALLING_CODES: [prefix: string, info: CountryInfo][] = [
  ['1', { name: 'US/CA', flag: '🇺🇸' }],
  ['44', { name: 'UK', flag: '🇬🇧' }],
  ['91', { name: 'India', flag: '🇮🇳' }],
  ['234', { name: 'Nigeria', flag: '🇳🇬' }],
  ['62', { name: 'Indonesia', flag: '🇮🇩' }],
  ['63', { name: 'Philippines', flag: '🇵🇭' }],
  ['7', { name: 'Russia/KZ', flag: '🇷🇺' }],
  ['48', { name: 'Poland', flag: '🇵🇱' }],
  ['84', { name: 'Vietnam', flag: '🇻🇳' }],
  ['33', { name: 'France', flag: '🇫🇷' }],
  ['49', { name: 'Germany', flag: '🇩🇪' }],
  ['34', { name: 'Spain', flag: '🇪🇸' }],
  ['55', { name: 'Brazil', flag: '🇧🇷' }],
  ['86', { name: 'China', flag: '🇨🇳' }],
  ['966', { name: 'Saudi Arabia', flag: '🇸🇦' }],
  ['880', { name: 'Bangladesh', flag: '🇧🇩' }],
];
CALLING_CODES.sort((a, b) => b[0].length - a[0].length);

/** Derives a country guess from an E.164-style phone number (no leading "+"). */
export function countryFromPhoneNumber(phoneNumber: string): CountryInfo | null {
  const digits = phoneNumber.replace(/[^0-9]/g, '');
  const match = CALLING_CODES.find(([prefix]) => digits.startsWith(prefix));
  return match ? match[1] : null;
}

/** Prefixes a bare E.164 digit string with "+" for display — tolerates a phoneNumber that already has one (a handful of pre-existing rentals stored an occasional provider echo that included it, before rentals.service.ts started stripping it). */
export function formatPhoneDisplay(phoneNumber: string): string {
  return `+${phoneNumber.replace(/^\+/, '')}`;
}

/** The same prefix list, shaped for a "Country" filter dropdown — value is the calling-code prefix the backend matches on. */
export const COUNTRY_OPTIONS: { value: string; name: string; flag: string }[] = CALLING_CODES.map(
  ([value, info]) => ({ value, ...info }),
);
