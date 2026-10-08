'use client';

import { useEffect, useMemo, useState } from 'react';
import toast from 'react-hot-toast';
import Select, { components, type MultiValue, type OptionProps } from 'react-select';
import { FiCheck } from 'react-icons/fi';
import { HiBookmark, HiOutlineBookmark } from 'react-icons/hi2';
import { Modal } from '@/components/Modal';
import { ServiceAvatar } from '@/components/marketing/ServiceAvatar';
import { formatPrice, type CountryOption, type ServiceOption } from '@/lib/dashboardFormat';
import { useRentalsStore } from '@/stores/rentalsStore';
import { useWalletStore } from '@/stores/walletStore';

// Mirrors the backend's RentalErrorCode (apps/backend/src/rentals/rental-error.ts)
// — RentalError defaults its message to the raw code string itself when no
// human message is passed at the throw site (e.g. NOT_ENOUGH_BALANCE), so
// without this map the user would see that literal code. Falls back to
// whatever the backend did send for any code not listed here.
const RENTAL_ERROR_MESSAGES: Record<string, string> = {
  UNKNOWN_SERVICE: 'Service not found',
  LTR_NOT_AVAILABLE: "Long-term rental isn't available for this service",
  MAX_PRICE_EXCEEDED: 'Price exceeded the maximum you allowed',
  NOT_ENOUGH_BALANCE: 'Not enough balance',
  NO_PROVIDER_MAPPING: "This service isn't available right now",
  NO_NUMBERS_AVAILABLE: 'No numbers available right now',
  TOO_MANY_ACTIVE_RENTALS: "You've reached your active-rental limit",
  ADMIN_CANNOT_RENT: "Admin accounts can't rent numbers",
};

function friendlyRentError(data: { code?: string; message?: string }): string {
  return (data.code && RENTAL_ERROR_MESSAGES[data.code]) || data.message || 'Failed';
}

interface WebsiteOption {
  value: string;
  label: string;
  service: ServiceOption;
  priceCents: number;
  perDay: boolean;
}

/**
 * Custom option row — react-select's default menu has no visible checkbox at
 * all (just a highlight tint), and no bookmark affordance. A plain closure
 * over the parent's bookmark state/handler (rather than react-select's
 * selectProps passthrough) — simplest way to get app state into a custom
 * subcomponent here, and this menu's options already re-render on every
 * search keystroke regardless.
 */
function makeWebsiteOptionRow(bookmarkedCodes: string[], onToggleBookmark: (code: string) => void) {
  return function WebsiteOptionRow(props: OptionProps<WebsiteOption, true>) {
    const { data, isSelected, isFocused } = props;
    const bookmarked = bookmarkedCodes.includes(data.service.code);
    return (
      <components.Option {...props}>
        <span className="flex min-w-0 items-center gap-2.5">
          <span
            className={`flex h-[18px] w-[18px] shrink-0 items-center justify-center rounded-[5px] border transition-colors ${
              isSelected
                ? 'border-indigo-600 bg-indigo-600'
                : isFocused
                  ? 'border-indigo-300 bg-white dark:bg-slate-900'
                  : 'border-slate-300 bg-white dark:border-slate-600 dark:bg-slate-900'
            }`}
          >
            {isSelected && <FiCheck size={12} className="text-white" strokeWidth={3} />}
          </span>
          <ServiceAvatar name={data.service.name} code={data.service.code} size={24} />
          <span className="min-w-0 flex-1 truncate text-sm font-medium text-slate-900 dark:text-slate-100">{data.label}</span>
          <span className="shrink-0 text-xs font-semibold text-slate-500 dark:text-slate-400">
            {formatPrice(data.priceCents)}
            {data.perDay ? '/day' : ''}
          </span>
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onToggleBookmark(data.service.code);
            }}
            title={bookmarked ? 'Remove bookmark' : 'Bookmark this service'}
            aria-label={bookmarked ? 'Remove bookmark' : 'Bookmark this service'}
            className={`shrink-0 p-0.5 transition-colors ${bookmarked ? 'text-indigo-600 dark:text-indigo-400' : 'text-slate-300 hover:text-slate-400 dark:text-slate-600 dark:hover:text-slate-500'}`}
          >
            {bookmarked ? <HiBookmark size={16} /> : <HiOutlineBookmark size={16} />}
          </button>
        </span>
      </components.Option>
    );
  };
}

// Real catalog lookups only — a bookmark whose service isn't in the real
// catalog simply doesn't render, rather than showing a shortcut to nothing.
const BOOKMARK_MATCHES: { label: string; keywords: string[] }[] = [
  { label: 'Telegram', keywords: ['telegram'] },
  { label: 'WhatsApp', keywords: ['whatsapp'] },
  { label: 'Google / Gmail', keywords: ['google', 'gmail'] },
  { label: 'OpenAI / ChatGPT', keywords: ['openai', 'chatgpt'] },
];

// Short-term has exactly one real duration (the service's own rentMinutes —
// no fixed-day short packages exist). Long-term is billed one day at a time
// with no fixed-length packages either (see LtrBillingCron) — these four
// pills are visual shortcuts into long-term mode, not distinct priced
// products; picking any of them means "long term", same as the tab above.
const LONG_TERM_DURATIONS = ['3 Days', '7 Days', '14 Days', '30 Days'];

/**
 * The "Get a Verification Number" modal — extracted out of RentNumberButton
 * so it can be opened from more than one trigger (the Dashboard's own
 * button, and a clicked service card on the public Pricing page for an
 * already-logged-in visitor) without duplicating this entire form. Mounted
 * fresh on every open (same lifecycle Modal.tsx itself documents), so every
 * piece of local state below simply starts at its right default each time —
 * no separate reset-on-open function needed.
 */
export function RentNumberModal({
  services,
  initialServiceCode,
  onClose,
  onSuccess,
}: {
  services: ServiceOption[];
  /** Pre-selects this service on open instead of the catalog's first entry — set when arriving from a Pricing card or a `?service=` deep link. */
  initialServiceCode?: string;
  onClose: () => void;
  /**
   * Called (in addition to onClose) only when at least one rental actually
   * went through — lets a caller on a page that isn't the dashboard itself
   * (e.g. PricingPageGrid) send the user somewhere they can actually see
   * the new rental, instead of leaving them on the same page with no
   * visible confirmation beyond the modal quietly closing.
   */
  onSuccess?: () => void;
}) {
  const [term, setTerm] = useState<'short' | 'long'>('short');
  const [longDuration, setLongDuration] = useState(LONG_TERM_DURATIONS[0]);
  const [selectedCodes, setSelectedCodes] = useState<string[]>(
    // Nothing is preselected unless the modal was opened for a specific service.
    initialServiceCode ? [initialServiceCode] : [],
  );
  const [countries, setCountries] = useState<CountryOption[]>([]);
  const [selectedCountry, setSelectedCountry] = useState('');
  const [renting, setRenting] = useState(false);
  const [bookmarkedCodes, setBookmarkedCodes] = useState<string[]>([]);
  const balanceCents = useWalletStore((s) => s.balanceCents);

  // Outside the Dashboard (e.g. opened from the public Pricing page) nothing
  // else has hydrated the wallet store yet — a one-shot refresh here covers
  // both contexts; harmless and idempotent when the Dashboard already kept
  // it fresh via its own polling.
  useEffect(() => {
    void useWalletStore.getState().refresh();
  }, []);

  // Backed by GET /bookmarks (per-account, not per-device) — loaded once on
  // mount so the row is ready by the time the modal first opens. Falls back
  // to a few real, generically-useful catalog matches (see BOOKMARK_MATCHES
  // below) until the user has actually bookmarked something of their own.
  useEffect(() => {
    let cancelled = false;
    fetch('/api/bookmarks', { cache: 'no-store' })
      .then((res) => (res.ok ? res.json() : []))
      .then((data: string[]) => {
        if (!cancelled) setBookmarkedCodes(Array.isArray(data) ? data : []);
      })
      .catch(() => {
        // logged out / network error — just start with none bookmarked
      });
    return () => {
      cancelled = true;
    };
  }, []);

  function toggleBookmark(code: string) {
    const bookmarked = bookmarkedCodes.includes(code);
    // Optimistic — the button should flip instantly, not wait on the round trip.
    setBookmarkedCodes((prev) => (bookmarked ? prev.filter((c) => c !== code) : [...prev, code]));
    const request = bookmarked
      ? fetch(`/api/bookmarks/${code}`, { method: 'DELETE' })
      : fetch('/api/bookmarks', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ serviceCode: code }),
        });
    request
      .then((res) => (res.ok ? res.json() : null))
      .then((data: string[] | null) => {
        if (data) setBookmarkedCodes(data);
      })
      .catch(() => {
        // Roll back on failure — the optimistic flip above didn't actually stick.
        setBookmarkedCodes((prev) => (bookmarked ? [...prev, code] : prev.filter((c) => c !== code)));
      });
  }

  const bookmarkServices = useMemo(() => {
    if (bookmarkedCodes.length > 0) {
      return bookmarkedCodes
        .map((code) => services.find((s) => s.code === code))
        .filter((s): s is ServiceOption => !!s)
        .map((s) => ({ label: s.name, service: s }));
    }
    // Real catalog lookups only — a suggested default whose service isn't
    // in the real catalog simply doesn't render, rather than showing a
    // shortcut to nothing.
    return BOOKMARK_MATCHES.map(({ label, keywords }) => ({
      label,
      service: services.find((s) => keywords.some((k) => s.name.toLowerCase().includes(k))),
    })).filter((b): b is { label: string; service: ServiceOption } => !!b.service);
  }, [services, bookmarkedCodes]);

  // Real country options for the selected service, when the provider that
  // would fulfil it actually supports choosing one (see
  // GET /services/:code/countries — resolves to [] rather than a guess for
  // every provider that doesn't, so the dropdown below simply doesn't
  // render in that case instead of showing a fake choice). Only meaningful
  // for a single selected service — a bulk multi-service order has no one
  // provider/country to ask, so the section is skipped entirely then.
  const soloCode = selectedCodes.length === 1 ? selectedCodes[0] : null;
  useEffect(() => {
    setSelectedCountry('');
    if (!soloCode) {
      setCountries([]);
      return;
    }
    let cancelled = false;
    fetch(`/api/services/${soloCode}/countries`, { cache: 'no-store' })
      .then((res) => (res.ok ? res.json() : []))
      .then((data: CountryOption[]) => {
        if (!cancelled) setCountries(Array.isArray(data) ? data : []);
      })
      .catch(() => {
        if (!cancelled) setCountries([]);
      });
    return () => {
      cancelled = true;
    };
  }, [soloCode]);

  // Long Term only ever lists services that actually have LTR pricing —
  // switching the term filters the list instead of showing every service
  // and then failing (or silently charging the wrong price) for ones that
  // don't support it.
  const eligibleServices = useMemo(
    () => (term === 'long' ? services.filter((s) => !!s.ltrDailyPriceCents) : services),
    [services, term],
  );

  const selectedServices = eligibleServices.filter((s) => selectedCodes.includes(s.code));
  const primaryService = selectedServices[0];
  const websiteOptions: WebsiteOption[] = useMemo(
    () =>
      eligibleServices.map((s) => ({
        value: s.code,
        label: s.name,
        service: s,
        priceCents: term === 'long' ? (s.ltrDailyPriceCents ?? 0) : s.priceCents,
        perDay: term === 'long',
      })),
    [eligibleServices, term],
  );
  const selectedOptions = websiteOptions.filter((o) => selectedCodes.includes(o.value));
  // eligibleServices already filters to LTR-priced services when term is
  // 'long' (see above), so every selectedService qualifies by construction.
  const activeLtr = term === 'long' && selectedServices.length > 0;
  const totalPriceCents = selectedServices.reduce(
    (sum, s) => sum + (activeLtr ? (s.ltrDailyPriceCents ?? 0) : s.priceCents),
    0,
  );
  const selectedCountryEntry = countries.find((c) => c.code === selectedCountry);

  function toggleService(code: string) {
    setSelectedCodes((prev) => (prev.includes(code) ? prev.filter((c) => c !== code) : [...prev, code]));
  }

  function handleTermChange(next: 'short' | 'long') {
    setTerm(next);
    // A service selected under the previous term may not belong to the new
    // one (e.g. it has no LTR pricing) — drop only those, keep the rest,
    // rather than leaving a stale, now-invalid selection or wiping everything.
    const nextList = next === 'long' ? services.filter((s) => !!s.ltrDailyPriceCents) : services;
    const nextCodes = new Set(nextList.map((s) => s.code));
    setSelectedCodes((prev) => {
      const kept = prev.filter((c) => nextCodes.has(c));
      return kept;
    });
  }

  // Only ever called with a Long Term Days label — the short-term pill was
  // removed (there's no real duration choice there, see the render below).
  function handleDurationChange(label: string) {
    setLongDuration(label);
    handleTermChange('long');
  }

  async function handleRent(e: React.FormEvent) {
    e.preventDefault();
    if (selectedServices.length === 0) return;
    setRenting(true);
    // One POST per selected service, sequentially (not Promise.all) — this
    // is a real-money action per number, so a slow/failing provider for one
    // service shouldn't fire a burst of concurrent create() calls for the
    // rest. Best-effort: a failure on one service doesn't stop the others.
    let succeeded = 0;
    // Distinct friendly reasons only — one toast reports *why* renting
    // failed (e.g. "Not enough balance"), not a per-service breakdown
    // (previously showed "Telegram: NOT_ENOUGH_BALANCE; Icloud:
    // NOT_ENOUGH_BALANCE" inline, the raw backend code repeated per
    // service, which a user can't act on any more than the single
    // underlying reason already tells them).
    const failureReasons = new Set<string>();
    try {
      for (const s of selectedServices) {
        try {
          const res = await fetch('/api/rentals', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              serviceCode: s.code,
              ...(activeLtr && { isLtr: true }),
              // Only meaningful (and only fetched) for a single-service
              // selection — see soloCode above.
              ...(selectedServices.length === 1 && selectedCountry && { countryCode: selectedCountry }),
            }),
          });
          // A non-JSON body (e.g. a proxy's HTML error page) shouldn't
          // throw here and get mislabeled "network error" below — only an
          // actual failed fetch() should.
          const data = await res.json().catch(() => ({}));
          if (!res.ok) {
            failureReasons.add(friendlyRentError(data));
            continue;
          }
          succeeded += 1;
        } catch {
          failureReasons.add('Could not reach the server. Please try again.');
        }
      }
      if (succeeded > 0) useRentalsStore.getState().refresh();
      if (failureReasons.size === 0) {
        onClose();
        onSuccess?.();
      } else {
        const reasons = [...failureReasons].join(', ');
        toast.error(succeeded > 0 ? `${succeeded} of ${selectedServices.length} rented — ${reasons}` : reasons);
      }
    } finally {
      setRenting(false);
    }
  }

  return (
    <Modal
      title="Get a Verification Number"
      subtitle="Rent a private virtual number for instant SMS verification."
      onClose={onClose}
      maxWidthClassName="max-w-2xl"
      maxHeightClassName=""
    >
      <form onSubmit={handleRent} className="flex flex-col">
        {/* Everything above the price summary scrolls in its own region — the
            summary box, balance line, and action buttons below stay pinned to
            the bottom of the modal regardless of how tall this gets (many
            selected services, an open country list, etc). */}
        <div className="space-y-4">
        {/* flex-wrap — at narrow (mobile) widths the label + toggle pill
            group don't fit on one row; without wrapping, the shrink-0
            toggle group overflowed the modal's right edge instead of
            dropping to its own line. */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <label className="text-sm font-medium text-slate-700 dark:text-slate-300">Select Service / Application</label>
          <div className="flex shrink-0 rounded-lg border border-slate-200 p-0.5 text-sm font-medium dark:border-slate-700">
            <button
              type="button"
              onClick={() => handleTermChange('short')}
              className={`rounded-md px-3 py-1.5 transition-colors ${
                term === 'short' ? 'bg-indigo-600 text-white' : 'text-slate-500 hover:text-slate-700 dark:text-slate-400 dark:hover:text-slate-300'
              }`}
            >
              Short Term Rental
            </button>
            <button
              type="button"
              onClick={() => handleTermChange('long')}
              className={`rounded-md px-3 py-1.5 transition-colors ${
                term === 'long' ? 'bg-indigo-600 text-white' : 'text-slate-500 hover:text-slate-700 dark:text-slate-400 dark:hover:text-slate-300'
              }`}
            >
              Long Term Rental
            </button>
          </div>
        </div>

        {/* Short-term has no real duration choice — every service's window
            is fixed to its own rentMinutes, nothing to pick — so this
            pill row only appears for Long Term, where 3/7/14/30 Days are
            genuine (if equivalent-billing) shortcuts. */}
        {term === 'long' && (
          <div className="flex flex-wrap gap-2">
            {LONG_TERM_DURATIONS.map((label) => {
              const active = label === longDuration;
              return (
                <button
                  key={label}
                  type="button"
                  onClick={() => handleDurationChange(label)}
                  className={`rounded-full border px-3 py-1.5 text-xs font-medium transition-colors ${
                    active
                      ? 'border-indigo-500 bg-indigo-50 text-indigo-600 dark:bg-indigo-500/10 dark:text-indigo-400'
                      : 'border-slate-200 text-slate-600 hover:border-slate-300 dark:border-slate-700 dark:text-slate-300 dark:hover:border-slate-600'
                  }`}
                >
                  {label}
                </button>
              );
            })}
          </div>
        )}

        {bookmarkServices.length > 0 && (
          <div>
            <p className="mb-1.5 flex items-center gap-1.5 text-xs font-medium text-slate-500 dark:text-slate-400">
              <HiBookmark size={13} className="text-indigo-500" /> BookMark
            </p>
            <div className="flex flex-wrap gap-2">
              {bookmarkServices.map(({ label, service }) => (
                <button
                  key={label}
                  type="button"
                  onClick={() => toggleService(service!.code)}
                  className={`rounded-lg border px-3 py-1.5 text-xs font-medium transition-colors ${
                    selectedCodes.includes(service!.code)
                      ? 'border-indigo-500 bg-indigo-50 text-indigo-600 dark:bg-indigo-500/10 dark:text-indigo-400'
                      : 'border-slate-200 text-slate-600 hover:border-slate-300 dark:border-slate-700 dark:text-slate-300 dark:hover:border-slate-600'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>
        )}

        <div>
          <div className="mb-1.5 flex items-center justify-between">
            <label className="text-sm font-medium text-slate-700 dark:text-slate-300">Select Website</label>
            {selectedCodes.length > 0 && (
              <span className="text-xs text-slate-400 dark:text-slate-500">
                {selectedCodes.length} {selectedCodes.length === 1 ? 'service' : 'services'} selected
              </span>
            )}
          </div>
          <Select<WebsiteOption, true>
            isMulti
            unstyled
            // A fixed instanceId keeps react-select's generated element ids
            // identical on the server and the client (its default counter
            // differs between them and caused a hydration mismatch).
            instanceId="rent-number-website"
            inputId="rent-number-website-select"
            options={websiteOptions}
            value={selectedOptions}
            onChange={(opts) => setSelectedCodes((opts as MultiValue<WebsiteOption>).map((o) => o.value))}
            placeholder="Select a website or service..."
            // Opens downward when there is room and flips up when there isn't,
            // so the option list stays inside the modal instead of off-screen.
            menuPlacement="auto"
            hideSelectedOptions={false}
            closeMenuOnSelect={false}
            noOptionsMessage={() =>
              eligibleServices.length === 0 ? 'No services currently offer long-term rentals.' : 'No services match'
            }
            components={{ Option: makeWebsiteOptionRow(bookmarkedCodes, toggleBookmark) }}
            classNames={{
              container: () => 'relative',
              // dark:bg-slate-800, not -900 — the modal itself is
              // dark:bg-slate-900, and a form control the exact same
              // shade as the surface it sits on reads as part of the
              // background instead of a distinct, clickable field.
              control: ({ isFocused }) =>
                `rounded-xl border bg-white px-2.5 py-1.5 text-sm shadow-sm transition-colors dark:bg-slate-800 ${
                  isFocused ? 'border-indigo-500 ring-2 ring-indigo-500/20' : 'border-slate-200 dark:border-slate-700'
                }`,
              placeholder: () => 'text-slate-400 dark:text-slate-500',
              input: () => 'text-slate-900 dark:text-slate-100',
              // Selected chips can grow to a lot of lines with many
              // services picked — cap that area's own height with its
              // own scroll too, so it can never be the thing that grows
              // the modal either.
              valueContainer: () => 'gap-1 py-0.5 max-h-24 overflow-y-auto',
              menu: () => 'absolute left-0 right-0 z-20 mt-2 rounded-xl border border-slate-200 bg-white shadow-lg overflow-hidden dark:border-slate-700 dark:bg-slate-900',
              menuList: () => 'max-h-60 py-1.5',
              option: ({ isFocused }) => `px-3 py-2.5 cursor-pointer ${isFocused ? 'bg-slate-50 dark:bg-slate-800' : 'bg-white dark:bg-slate-900'}`,
              noOptionsMessage: () => 'px-3 py-6 text-center text-sm text-slate-400 dark:text-slate-500',
              multiValue: () => 'flex items-center gap-1.5 rounded-lg bg-indigo-50 pl-2 pr-1 py-1 m-0.5 dark:bg-indigo-500/10',
              multiValueLabel: () => 'text-xs font-semibold text-indigo-700 dark:text-indigo-400',
              multiValueRemove: () => 'rounded-md p-0.5 text-indigo-400 hover:bg-indigo-100 hover:text-indigo-700 dark:text-indigo-500 dark:hover:bg-indigo-500/20 dark:hover:text-indigo-300',
              indicatorSeparator: () => 'hidden',
              dropdownIndicator: () => 'shrink-0 text-slate-400 px-1.5 dark:text-slate-500',
              clearIndicator: () => 'shrink-0 text-slate-400 px-1.5 cursor-pointer hover:text-slate-600 dark:text-slate-500 dark:hover:text-slate-300',
            }}
          />
        </div>

        {countries.length > 0 && (
          <div>
            <label className="mb-1.5 block text-sm font-medium text-slate-700 dark:text-slate-300">Select Country</label>
            <select
              value={selectedCountry}
              onChange={(e) => setSelectedCountry(e.target.value)}
              className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-indigo-500/30 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
            >
              <option value="">Provider default</option>
              {countries.map((c) => (
                <option key={c.code} value={c.code}>
                  {c.name}
                  {c.availableCount !== undefined ? ` (${c.availableCount} available)` : ''}
                </option>
              ))}
            </select>
          </div>
        )}
        </div>

        <div className="shrink-0 space-y-4 pt-4">
        <div className="space-y-1.5 rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 text-sm dark:border-slate-700 dark:bg-slate-800">
          <div className="flex justify-between gap-3">
            <span className="shrink-0 text-slate-500 dark:text-slate-400">Service:</span>
            <span className="truncate text-right font-medium text-slate-900 dark:text-slate-100">
              {selectedServices.length === 0
                ? '—'
                : selectedServices.length === 1
                  ? primaryService!.name
                  : selectedServices.map((s) => s.name).join(', ')}
            </span>
          </div>
          {selectedCountryEntry && (
            <div className="flex justify-between border-t border-slate-200 pt-1.5 dark:border-slate-700">
              <span className="text-slate-500 dark:text-slate-400">Region:</span>
              <span className="font-medium text-slate-900 dark:text-slate-100">{selectedCountryEntry.name}</span>
            </div>
          )}
          {selectedCountryEntry?.availableCount !== undefined && (
            <div className="flex justify-between border-t border-slate-200 pt-1.5 dark:border-slate-700">
              <span className="text-slate-500 dark:text-slate-400">Available Stock:</span>
              <span className="font-medium text-emerald-600">{selectedCountryEntry.availableCount} numbers online</span>
            </div>
          )}
          <div className="flex justify-between border-t border-slate-200 pt-1.5 dark:border-slate-700">
            <span className="text-slate-500 dark:text-slate-400">
              {activeLtr ? 'Price / day:' : selectedServices.length > 1 ? 'Total Rental Cost (all):' : 'Total Rental Cost:'}
            </span>
            <span className="font-semibold text-indigo-600 dark:text-indigo-400">
              {selectedServices.length > 0 ? formatPrice(totalPriceCents) : '—'}
            </span>
          </div>
        </div>

        <div className="flex items-center justify-between text-xs">
          <span className="text-slate-400 dark:text-slate-500">
            Available Balance: {balanceCents !== null ? formatPrice(balanceCents) : '—'}
          </span>
          {!activeLtr && primaryService && selectedServices.length === 1 && (
            <span className="font-medium text-emerald-600">
              Auto-refunds if no SMS received in {primaryService.rentMinutes}m
            </span>
          )}
        </div>

        <div className="flex gap-2 border-t border-slate-100 pt-4 dark:border-slate-800">
          <button
            type="button"
            onClick={onClose}
            className="flex-1 rounded-lg border border-slate-200 py-2.5 text-sm font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={renting || selectedServices.length === 0}
            className="flex flex-1 items-center justify-center gap-1.5 rounded-lg bg-indigo-600 py-2.5 text-sm font-medium text-white hover:bg-indigo-500 disabled:opacity-50"
          >
            {renting
              ? 'Renting…'
              : selectedServices.length === 0
                ? 'Get Number'
                : selectedServices.length === 1
                  ? `Get Number (${formatPrice(totalPriceCents)}${activeLtr ? '/day' : ''})`
                  : `Get ${selectedServices.length} Numbers (${formatPrice(totalPriceCents)}${activeLtr ? '/day' : ''})`}
          </button>
        </div>
        </div>
      </form>
    </Modal>
  );
}
