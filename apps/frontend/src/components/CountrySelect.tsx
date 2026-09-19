import { COUNTRY_OPTIONS } from '@/lib/phoneCountry';

/**
 * "All Countries" + per-country dropdown used to filter Rentals/Wallet
 * history by phone country — was hand-duplicated in both.
 */
export function CountrySelect({
  value,
  onChange,
  title,
}: {
  value: string;
  onChange: (value: string) => void;
  title?: string;
}) {
  return (
    <select
      value={value}
      onChange={(e) => onChange(e.target.value)}
      title={title}
      className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700 focus:outline-none focus:ring-2 focus:ring-indigo-500/30 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300"
    >
      <option value="">All Countries</option>
      {COUNTRY_OPTIONS.map((c) => (
        <option key={c.value} value={c.value}>
          {c.flag} {c.name}
        </option>
      ))}
    </select>
  );
}
