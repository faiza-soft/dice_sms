'use client';

import { useEffect, useState } from 'react';
import toast from 'react-hot-toast';
import { components, type GroupBase, type OptionProps, type OptionsOrGroups } from 'react-select';
import { AsyncPaginate } from 'react-select-async-paginate';
import { HiBookmark, HiOutlineBookmark } from 'react-icons/hi2';
import { Modal } from '@/components/Modal';
import { ProviderCodeBadge } from '@/components/ProviderCodeBadge';
import { ServiceAvatar } from '@/components/marketing/ServiceAvatar';
import { formatPrice, type ServiceOption } from '@/lib/dashboardFormat';
import { US_STATE_AREA_CODES } from '@/lib/usStateAreaCodes';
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
  AREA_CODE_NOT_SUPPORTED: 'No provider can reserve a number for that state right now',
  PROVIDER_NOT_AVAILABLE: 'That provider is no longer available — pick another and try again',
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

/** GET /services/browse's item shape — a superset of ServiceOption (adds category, stats, etc.) that we only pick the fields we need from. */
interface BrowseServiceItem {
  code: string;
  name: string;
  priceCents: number;
  ltrDailyPriceCents?: number | null;
  rentMinutes: number;
  /** Every provider's version of this service — only present when there's more than one. */
  variants?: { priceCents: number }[];
}

interface BrowseResponse {
  items: BrowseServiceItem[];
  page: number;
  pageCount: number;
}

/**
 * GET /services/:code/price-options' row shape — see
 * ServicesService.getFamilyPriceOptions. Deliberately carries no service
 * name and no provider name — just which exact (service, provider) pair
 * this price belongs to, for pinning on submit (CreateRentalDto).
 */
interface PriceOption {
  serviceCode: string;
  providerAccountId: string;
  priceCents: number;
  stockCount: number | null;
  supportsAreaCode: boolean;
  /** Real RECEIVED/FINISHED rate for this exact (service, provider) pair — null when it has no rental history yet, never a fabricated number. */
  successRatePercent: number | null;
  /** Which provider this is — only sent to users an admin allowed to see it. */
  providerCode?: string | null;
}

function priceOptionKey(o: PriceOption): string {
  return `${o.serviceCode}:${o.providerAccountId}`;
}

// Fetched 20 at a time per scroll-to-bottom page, but the menu's own
// visible height only ever shows 4 rows at once (see menuList's max-h-44
// and option's h-11 classnames below) — scrolling within the open menu
// reveals the rest of whatever's already been fetched before triggering the next
// 20-item page load.
const PAGE_SIZE = 20;

function toWebsiteOption(s: BrowseServiceItem, term: 'short' | 'long'): WebsiteOption {
  // The cheapest option, which is also the one preselected once this is picked.
  const lowestPriceCents = Math.min(s.priceCents, ...(s.variants ?? []).map((v) => v.priceCents));
  return {
    value: s.code,
    label: s.name,
    service: { code: s.code, name: s.name, priceCents: s.priceCents, ltrDailyPriceCents: s.ltrDailyPriceCents, rentMinutes: s.rentMinutes },
    priceCents: term === 'long' ? (s.ltrDailyPriceCents ?? 0) : lowestPriceCents,
    perDay: term === 'long',
  };
}

/**
 * Custom option row — react-select's default menu has no bookmark
 * affordance. A plain closure over the parent's bookmark state/handler
 * (rather than react-select's selectProps passthrough) — simplest way to
 * get app state into a custom subcomponent here, and this menu's options
 * already re-render on every search keystroke regardless.
 */
function makeWebsiteOptionRow(bookmarkedCodes: string[], onToggleBookmark: (service: WebsiteOption) => void) {
  return function WebsiteOptionRow(props: OptionProps<WebsiteOption, false>) {
    const { data } = props;
    const bookmarked = bookmarkedCodes.includes(data.service.code);
    return (
      <components.Option {...props}>
        {/* w-full — without it this row only takes its own content's
            width within the option div, not the full row, so ml-auto on
            the bookmark button below had no real space to push into. */}
        <span className="flex w-full min-w-0 items-center gap-2.5">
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
              onToggleBookmark(data);
            }}
            title={bookmarked ? 'Remove bookmark' : 'Bookmark this service'}
            aria-label={bookmarked ? 'Remove bookmark' : 'Bookmark this service'}
            // ml-auto pushes this all the way to the row's own right edge
            // (flush with the price column above/below it, not just a
            // little after the price) instead of sitting right next to it.
            className={`ml-auto shrink-0 p-0.5 transition-colors ${bookmarked ? 'text-indigo-600 dark:text-indigo-400' : 'text-slate-300 hover:text-slate-400 dark:text-slate-600 dark:hover:text-slate-500'}`}
          >
            {bookmarked ? <HiBookmark size={16} /> : <HiOutlineBookmark size={16} />}
          </button>
        </span>
      </components.Option>
    );
  };
}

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
 *
 * The "Select Website" dropdown lazy-loads 20 services at a time from
 * GET /services/browse (scroll for more, type to search server-side)
 * instead of being handed the whole active catalog up front — the catalog
 * is large enough that shipping it in full on every Dashboard/Rentals page
 * load was pure waste for a control most visits never even open.
 */
export function RentNumberModal({
  initialServiceCode,
  initialTerm,
  onClose,
  onSuccess,
}: {
  /** Pre-selects this service on open instead of nothing — set when arriving from a Pricing card or a `?service=` deep link. */
  initialServiceCode?: string;
  /** Opens straight into Long Term Rental instead of the usual Short Term default — set when arriving from a caller already scoped to long-term (e.g. ServicesClient's own "Long-term rentals" tab), so picking it there doesn't cost an extra click here too. */
  initialTerm?: 'short' | 'long';
  onClose: () => void;
  /**
   * Called (in addition to onClose) only when the rental actually went
   * through — lets a caller on a page that isn't the dashboard itself (e.g.
   * PricingPageGrid) send the user somewhere they can actually see the new
   * rental, instead of leaving them on the same page with no visible
   * confirmation beyond the modal quietly closing.
   */
  onSuccess?: () => void;
}) {
  const [term, setTerm] = useState<'short' | 'long'>(initialTerm ?? 'short');
  const [longDuration, setLongDuration] = useState(LONG_TERM_DURATIONS[0]);
  const [selectedOption, setSelectedOption] = useState<WebsiteOption | null>(null);
  const [renting, setRenting] = useState(false);
  // The last attempt to load the list failed — "no match" would be a lie then.
  const [loadFailed, setLoadFailed] = useState(false);
  const [bookmarks, setBookmarks] = useState<WebsiteOption[]>([]);
  const balanceCents = useWalletStore((s) => s.balanceCents);

  // Flat, unlabelled price list spanning the selected service's whole
  // family (see ServicesService.getFamilyPriceOptions) — powers both the
  // "State" picker (only rows with supportsAreaCode, belonging to the
  // dropdown's own primary service, qualify) and the "no state selected"
  // price list. Short-term only (see the render below); long-term keeps
  // the single service-level price it always had. [] (not an error) when
  // the service has no active provider yet, or the request fails — the
  // modal just falls back to the original single-price flow with no
  // providerAccountId sent, same as before this feature existed.
  const [priceOptions, setPriceOptions] = useState<PriceOption[]>([]);
  // '' = "No preference" — the default. Any other value is an areaCode
  // from US_STATE_AREA_CODES.
  const [selectedAreaCode, setSelectedAreaCode] = useState('');
  // priceOptionKey() of whichever row is picked — identifies a specific
  // (serviceCode, providerAccountId) pair, not just a provider, since the
  // same price list can span several real Service rows in one family.
  const [selectedPriceKey, setSelectedPriceKey] = useState<string | null>(null);

  useEffect(() => {
    setSelectedAreaCode('');
    setPriceOptions([]);
    setSelectedPriceKey(null);
    if (!selectedOption || term !== 'short') return;
    let cancelled = false;
    fetch(`/api/services/${selectedOption.value}/price-options`, { cache: 'no-store' })
      .then((res) => (res.ok ? res.json() : []))
      .then((data: PriceOption[]) => {
        if (cancelled || !Array.isArray(data)) return;
        setPriceOptions(data);
        // Already sorted cheapest-first by the backend — default to that
        // one rather than forcing a choice before the modal shows any price.
        setSelectedPriceKey(data[0] ? priceOptionKey(data[0]) : null);
      })
      .catch(() => {
        // Falls back to the single-price flow below — nothing to set.
      });
    return () => {
      cancelled = true;
    };
  }, [selectedOption, term]);

  // Any area-code-capable row in this family qualifies — priceOptions is
  // already scoped to the whole family the customer picked (see
  // ServicesService.getFamilyPriceOptions), so every row in it is the same
  // real product, just a different provider's price. Previously restricted
  // to serviceCode === selectedOption?.value (the literal primary row)
  // only because, before Service.familyKey's "one row per provider"
  // convention was enforced everywhere, the area-code-capable provider
  // happened to live on the primary row itself — once an admin migrates a
  // family onto that convention (splitting a dual-mapped primary into two
  // single-provider rows), the area-code-capable mapping moves to its own
  // sibling row and that old check would wrongly hide the State picker,
  // even though reserveNumberFromPinnedProvider's own pinned
  // (serviceCode, providerAccountId) path has no such primary restriction.
  const areaCodeCapableOptions = priceOptions.filter((o) => o.supportsAreaCode);

  function handleAreaCodeChange(areaCode: string) {
    setSelectedAreaCode(areaCode);
    if (!areaCode) {
      setSelectedPriceKey(priceOptions[0] ? priceOptionKey(priceOptions[0]) : null);
      return;
    }
    // Only the provider(s) that actually honour area-code-scoped reservation
    // qualify once a state is picked — same restriction the backend itself
    // enforces (ProviderAdapter.supportsAreaCode), just mirrored here so the
    // modal shows the real price up front instead of a guess.
    setSelectedPriceKey(areaCodeCapableOptions[0] ? priceOptionKey(areaCodeCapableOptions[0]) : null);
  }

  const selectedPriceOption = priceOptions.find((o) => priceOptionKey(o) === selectedPriceKey) ?? null;

  // Outside the Dashboard (e.g. opened from the public Pricing page) nothing
  // else has hydrated the wallet store yet — a one-shot refresh here covers
  // both contexts; harmless and idempotent when the Dashboard already kept
  // it fresh via its own polling.
  useEffect(() => {
    void useWalletStore.getState().refresh();
  }, []);

  // Backed by GET /bookmarks (per-account, not per-device) — loaded once on
  // mount so the row is ready by the time the modal first opens. Starts
  // empty (no suggested defaults) and the row stays hidden until the
  // customer bookmarks something of their own. Returns full service data
  // (not just codes) precisely so this row never needs the full catalog.
  useEffect(() => {
    let cancelled = false;
    fetch('/api/bookmarks', { cache: 'no-store' })
      .then((res) => (res.ok ? res.json() : []))
      .then((data: BrowseServiceItem[]) => {
        if (!cancelled && Array.isArray(data)) setBookmarks(data.map((s) => toWebsiteOption(s, 'short')));
      })
      .catch(() => {
        // logged out / network error — just start with none bookmarked
      });
    return () => {
      cancelled = true;
    };
  }, []);

  // initialServiceCode (a deep link's own service) may well not be on the
  // dropdown's first lazy-loaded page, so it's resolved directly by code
  // instead — see services.service.ts's findByCode() for why findBrowse's
  // own name-substring search can't be reused for this.
  useEffect(() => {
    if (!initialServiceCode) return;
    let cancelled = false;
    fetch(`/api/services/${initialServiceCode}`, { cache: 'no-store' })
      .then((res) => (res.ok ? res.json() : null))
      .then((data: BrowseServiceItem | null) => {
        if (!cancelled && data) setSelectedOption(toWebsiteOption(data, 'short'));
      })
      .catch(() => {
        // Deep link didn't resolve — just open with nothing preselected.
      });
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  function toggleBookmark(service: WebsiteOption) {
    const code = service.service.code;
    const bookmarked = bookmarks.some((b) => b.service.code === code);
    // Optimistic — the button should flip instantly, not wait on the round trip.
    setBookmarks((prev) => (bookmarked ? prev.filter((b) => b.service.code !== code) : [...prev, service]));
    const request = bookmarked
      ? fetch(`/api/bookmarks/${code}`, { method: 'DELETE' })
      : fetch('/api/bookmarks', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ serviceCode: code }),
        });
    request
      .then((res) => (res.ok ? res.json() : null))
      .then((data: BrowseServiceItem[] | null) => {
        if (data) setBookmarks(data.map((s) => toWebsiteOption(s, 'short')));
      })
      .catch(() => {
        // Roll back on failure — the optimistic flip above didn't actually stick.
        setBookmarks((prev) => (bookmarked ? [...prev, service] : prev.filter((b) => b.service.code !== code)));
      });
  }

  const activeLtr = term === 'long' && !!selectedOption;
  const priceCents = selectedOption
    ? activeLtr
      ? (selectedOption.service.ltrDailyPriceCents ?? 0)
      : (selectedPriceOption?.priceCents ?? selectedOption.service.priceCents)
    : 0;

  function selectBookmark(service: WebsiteOption) {
    setSelectedOption((prev) => (prev?.value === service.service.code ? null : { ...service, perDay: term === 'long' }));
  }

  function handleTermChange(next: 'short' | 'long') {
    setTerm(next);
    // A service selected under the previous term may not belong to the new
    // one (e.g. it has no LTR pricing) — drop it rather than leaving a
    // stale, now-invalid selection.
    setSelectedOption((prev) => {
      if (!prev) return null;
      if (next === 'long' && !prev.service.ltrDailyPriceCents) return null;
      return { ...prev, perDay: next === 'long' };
    });
  }

  // Only ever called with a Long Term Days label — the short-term pill was
  // removed (there's no real duration choice there, see the render below).
  function handleDurationChange(label: string) {
    setLongDuration(label);
    handleTermChange('long');
  }

  async function loadServiceOptions(
    inputValue: string,
    _loadedOptions: OptionsOrGroups<WebsiteOption, GroupBase<WebsiteOption>>,
    additional: { page: number } | undefined,
  ): Promise<{ options: WebsiteOption[]; hasMore: boolean; additional: { page: number } }> {
    const page = additional?.page ?? 1;
    const params = new URLSearchParams({
      page: String(page),
      limit: String(PAGE_SIZE),
      type: term,
      ...(inputValue && { search: inputValue }),
    });
    try {
      const res = await fetch(`/api/services/browse?${params.toString()}`, { cache: 'no-store' });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const data: BrowseResponse = await res.json();
      setLoadFailed(false);
      return {
        options: data.items.map((s) => toWebsiteOption(s, term)),
        hasMore: data.page < data.pageCount,
        additional: { page: page + 1 },
      };
    } catch (err) {
      // Rethrown, not returned as an empty page: the dropdown would remember
      // that as the real answer. This way it asks again (reloadOnErrorTimeout).
      setLoadFailed(true);
      throw err;
    }
  }

  async function handleRent(e: React.FormEvent) {
    e.preventDefault();
    if (!selectedOption) return;
    setRenting(true);
    // Not mutate() — that helper's error toast reads only data.message, which
    // would lose friendlyRentError()'s code→human-message mapping below (e.g.
    // NOT_ENOUGH_BALANCE). Same loading→success/error toast-id morph as
    // mutate(), done manually so that mapping survives.
    const toastId = toast.loading('Renting a number…');
    try {
      const res = await fetch('/api/rentals', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          // The selected price row names the exact (service, provider)
          // pair to rent — may be a family sibling of the dropdown's own
          // primary code, not necessarily that code itself.
          serviceCode: selectedPriceOption ? selectedPriceOption.serviceCode : selectedOption.value,
          ...(activeLtr && { isLtr: true }),
          // Both omitted for long-term (priceOptions is never fetched for
          // that term — see its own effect above), same as before this
          // feature existed.
          ...(!activeLtr && selectedPriceOption && { providerAccountId: selectedPriceOption.providerAccountId }),
          ...(!activeLtr && selectedAreaCode && { areaCode: selectedAreaCode }),
        }),
      });
      // A non-JSON body (e.g. a proxy's HTML error page) shouldn't throw
      // here and get mislabeled "network error" below — only an actual
      // failed fetch() should.
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        toast.error(friendlyRentError(data), { id: toastId });
        return;
      }
      toast.success('Number rented.', { id: toastId });
      useRentalsStore.getState().refresh();
      onClose();
      onSuccess?.();
    } catch {
      toast.error('Could not reach the server. Please try again.', { id: toastId });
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
      // Natural height, not fixed — a fixed height (tried 500px, then
      // 540px) left a large dead gap between the dropdown and the price
      // summary whenever the form's actual content was shorter than that
      // (no bookmark row, no country select, dropdown closed), which looked
      // broken rather than clean. The modal just sizes to whatever's
      // actually showing, same as before any of this.
      maxHeightClassName=""
    >
      <form onSubmit={handleRent} className="flex flex-col">
        {/* No overflow-y-auto here on purpose, even though this section can
            visually exceed its own natural content height when the dropdown
            is open — the "Select Website" dropdown's open menu is
            `position: absolute` relative to its own control (inline, not a
            portal — tried that twice, it mispositioned the menu entirely in
            practice despite matching react-select's own documented API).
            An absolutely-positioned child still grows its nearest
            overflow:auto ancestor's scrollHeight when it visually extends
            past that ancestor's own bounds, even though the child itself
            never needs to scroll — overflow-y-auto here turned every
            dropdown open into a second, unwanted scrollbar. Leaving this
            unconstrained lets the open menu float freely over whatever's
            below it (the summary box, balance line, buttons) exactly like
            any ordinary page dropdown — those are still reachable the
            instant the menu closes, nothing is ever permanently hidden. */}
        <div className="space-y-5">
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

        {bookmarks.length > 0 && (
          <div>
            <p className="mb-1.5 flex items-center gap-1.5 text-xs font-medium text-slate-500 dark:text-slate-400">
              <HiBookmark size={13} className="text-indigo-500" /> BookMark
            </p>
            <div className="flex flex-wrap gap-2">
              {bookmarks.map((b) => (
                <button
                  key={b.value}
                  type="button"
                  onClick={() => selectBookmark(b)}
                  className={`rounded-lg border px-3 py-1.5 text-xs font-medium transition-colors ${
                    selectedOption?.value === b.value
                      ? 'border-indigo-500 bg-indigo-50 text-indigo-600 dark:bg-indigo-500/10 dark:text-indigo-400'
                      : 'border-slate-200 text-slate-600 hover:border-slate-300 dark:border-slate-700 dark:text-slate-300 dark:hover:border-slate-600'
                  }`}
                >
                  {b.label}
                </button>
              ))}
            </div>
          </div>
        )}

        <div>
          <div className="mb-1.5 flex items-center justify-between">
            <label className="text-sm font-medium text-slate-700 dark:text-slate-300">Select Website</label>
            {/* Static, not a live selector — same convention as the public
                Pricing page's own badge (PricingPageGrid.tsx): every number
                here is US-issued, there's no real per-country catalog to
                switch between yet. */}
            <span className="shrink-0 text-xs text-slate-400 dark:text-slate-500">🇺🇸 United States</span>
          </div>
          <AsyncPaginate<WebsiteOption, GroupBase<WebsiteOption>, { page: number }, false>
            unstyled
            // A fixed instanceId keeps react-select's generated element ids
            // identical on the server and the client (its default counter
            // differs between them and caused a hydration mismatch).
            instanceId="rent-number-website"
            inputId="rent-number-website-select"
            value={selectedOption}
            onChange={(opt) => setSelectedOption(opt)}
            loadOptions={loadServiceOptions}
            // Reset the loaded pages/search whenever the term changes — a
            // service list loaded under "short" (different prices, and a
            // different eligible set once "long" filters to LTR-only) must
            // never be served stale from cache after switching tabs.
            cacheUniqs={[term]}
            debounceTimeout={300}
            reloadOnErrorTimeout={3000}
            defaultOptions
            placeholder="Select a website or service..."
            // Opens downward when there is room and flips up when there isn't,
            // so the option list stays inside the modal instead of off-screen.
            menuPlacement="auto"
            // react-select computes the menu's own height as an inline
            // style (based on menuPlacement's available-space calculation),
            // which always wins over the menuList classNames' max-height
            // below (a CSS class loses to an inline style no matter what
            // the class says) — that's why max-h-* alone never actually
            // constrained anything despite several attempts. This is the
            // real, documented way to cap it: 176px = exactly 4 × the
            // option row's own fixed h-11 (44px) height.
            maxMenuHeight={176}
            isClearable
            noOptionsMessage={({ inputValue }) =>
              loadFailed
                ? 'Could not load services. Trying again…'
                : term === 'long' && !inputValue
                  ? 'No services currently offer long-term rentals.'
                  : 'No services match'
            }
            loadingMessage={() => 'Loading…'}
            components={{ Option: makeWebsiteOptionRow(bookmarks.map((b) => b.service.code), toggleBookmark) }}
            // Layout for each option row, as real inline styles rather than
            // Tailwind classes — react-select's own base Option component
            // hard-codes `display: block` in its CSS-in-JS, unconditionally
            // (not skipped by the `unstyled` prop above), which beat a
            // plain `flex` class in the cascade no matter what `!important`
            // variant was tried: the row rendering as block instead of flex
            // meant `items-center` had nothing to center within, so content
            // sat flush at the row's own top edge inside the fixed 44px
            // height — more empty space below than above. An inline style
            // (this `styles` prop, not `classNames`) always wins over any
            // class, settling it for good rather than guessing again.
            styles={{
              option: (base) => ({
                ...base,
                display: 'flex',
                alignItems: 'center',
                // react-select's own base Option style centers content by
                // default (same "a plain class loses to an emotion-injected
                // inline style" issue the comment above already ran into
                // once) — explicit here so the service name actually packs
                // to the left instead.
                justifyContent: 'flex-start',
                textAlign: 'left',
                height: 44,
                paddingLeft: 12,
                paddingRight: 12,
                paddingTop: 0,
                paddingBottom: 0,
                boxSizing: 'border-box',
                cursor: 'pointer',
              }),
            }}
            classNames={{
              container: () => 'relative',
              // dark:bg-slate-800, not -900 — the modal itself is
              // dark:bg-slate-900, and a form control the exact same
              // shade as the surface it sits on reads as part of the
              // background instead of a distinct, clickable field.
              control: ({ isFocused }) =>
                `rounded-xl border bg-white px-3 py-2 text-sm shadow-sm transition-colors dark:bg-slate-800 ${
                  isFocused ? 'border-indigo-500 ring-2 ring-indigo-500/20' : 'border-slate-200 dark:border-slate-700'
                }`,
              placeholder: () => 'text-left text-slate-400 dark:text-slate-500',
              input: () => 'text-left text-slate-900 dark:text-slate-100',
              singleValue: () => 'text-left text-slate-900 dark:text-slate-100',
              menu: () => 'absolute left-0 right-0 z-20 mt-2 rounded-xl border border-slate-200 bg-white shadow-lg overflow-hidden dark:border-slate-700 dark:bg-slate-900',
              // The real height cap is the maxMenuHeight prop above (176px)
              // — this max-h-44 is just a harmless, consistent-looking
              // fallback for the rare case maxMenuHeight isn't honored
              // (e.g. a future react-select update). `option` below is
              // given an explicit h-11 (44px) instead of sizing to its own
              // content, so 4 × 44px = 176px lines up exactly either way.
              menuList: () => 'max-h-44 py-1.5',
              // No checkbox on each row any more — this is a single-select
              // dropdown (picking one replaces the previous pick, it was
              // never a multi-select), so a checkbox implied a selection
              // model this control doesn't have. The currently-selected
              // row's own background tint is the only indicator needed now.
              // Colour only here — layout (height/centering/padding) moved
              // to the styles.option prop below; see its comment for why.
              option: ({ isFocused, isSelected }) =>
                isSelected
                  ? 'bg-indigo-50 dark:bg-indigo-500/10'
                  : isFocused
                    ? 'bg-slate-50 dark:bg-slate-800'
                    : 'bg-white dark:bg-slate-900',
              noOptionsMessage: () => 'px-3 py-6 text-center text-sm text-slate-400 dark:text-slate-500',
              loadingMessage: () => 'px-3 py-6 text-center text-sm text-slate-400 dark:text-slate-500',
              indicatorSeparator: () => 'hidden',
              dropdownIndicator: () => 'shrink-0 text-slate-400 px-1.5 dark:text-slate-500',
              clearIndicator: () => 'shrink-0 text-slate-400 px-1.5 cursor-pointer hover:text-slate-600 dark:text-slate-500 dark:hover:text-slate-300',
            }}
          />
        </div>

        <div>
          <label className="mb-1.5 block text-left text-sm font-medium text-slate-700 dark:text-slate-300">Select Country</label>
          {/* Not disabled — stays clickable like a normal select, but
              there's only one option, since every number here is
              US-issued and there's no real per-country catalog to switch
              between yet. */}
          <select
            defaultValue="US"
            className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-left text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-indigo-500/30 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
          >
            <option value="US">United States</option>
          </select>
        </div>

        {/* Only for short-term — see the priceOptions effect's own
            comment. Hidden entirely when no row in this family supports
            area-code-scoped reservation, so a service with only
            Durian/Getatext mapped looks exactly like it always did. */}
        {!activeLtr && selectedOption && areaCodeCapableOptions.length > 0 && (
          <div>
            <label htmlFor="rent-number-area-code" className="mb-1.5 block text-left text-sm font-medium text-slate-700 dark:text-slate-300">State (optional)</label>
            <select
              id="rent-number-area-code"
              value={selectedAreaCode}
              onChange={(e) => handleAreaCodeChange(e.target.value)}
              className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-left text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-indigo-500/30 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
            >
              <option value="">No preference</option>
              {US_STATE_AREA_CODES.map((s) => (
                <option key={s.areaCode} value={s.areaCode}>
                  {s.label}
                </option>
              ))}
            </select>
          </div>
        )}

        {/* "No preference" branch — one flat, unlabelled price list
            spanning the whole family (every real Service sharing this
            one's familyKey × every active provider each carries — see
            getFamilyPriceOptions' own comment). Deliberately no service
            name and no provider name on any row — the customer picks a
            price, not an identity. Hidden once a state is chosen above
            (handleAreaCodeChange pins the first area-code-capable row
            instead) and whenever there's only one option to begin with
            (nothing to choose between). */}
        {!activeLtr && selectedOption && !selectedAreaCode && (priceOptions.length > 1 || priceOptions[0]?.providerCode) && (
          <div>
            <label className="mb-1.5 block text-left text-sm font-medium text-slate-700 dark:text-slate-300">Price</label>
            <div className="flex flex-wrap gap-2">
              {priceOptions.map((o) => (
                <button
                  key={priceOptionKey(o)}
                  type="button"
                  onClick={() => setSelectedPriceKey(priceOptionKey(o))}
                  className={`flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-medium transition-colors ${
                    selectedPriceKey === priceOptionKey(o)
                      ? 'border-indigo-500 bg-indigo-50 text-indigo-600 dark:bg-indigo-500/10 dark:text-indigo-400'
                      : 'border-slate-200 text-slate-600 hover:border-slate-300 dark:border-slate-700 dark:text-slate-300 dark:hover:border-slate-600'
                  }`}
                >
                  <ProviderCodeBadge code={o.providerCode} />
                  {formatPrice(o.priceCents)}
                </button>
              ))}
            </div>
          </div>
        )}
        </div>

        <div className="shrink-0 space-y-4 pt-5">
        <div className="space-y-2 rounded-xl border border-slate-200 bg-slate-50 px-4 py-3.5 text-sm dark:border-slate-700 dark:bg-slate-800">
          <div className="flex justify-between gap-3">
            <span className="shrink-0 text-slate-500 dark:text-slate-400">Service:</span>
            <span className="truncate text-right font-medium text-slate-900 dark:text-slate-100">
              {selectedOption ? selectedOption.label : '—'}
            </span>
          </div>
          <div className="flex justify-between border-t border-slate-200 pt-2 dark:border-slate-700">
            <span className="text-slate-500 dark:text-slate-400">{activeLtr ? 'Price / day:' : 'Total Rental Cost:'}</span>
            <span className="flex items-center gap-1.5 font-semibold text-indigo-600 dark:text-indigo-400">
              {!activeLtr && <ProviderCodeBadge code={selectedPriceOption?.providerCode} />}
              {selectedOption ? formatPrice(priceCents) : '—'}
            </span>
          </div>
        </div>

        <div className="flex items-center justify-between text-xs">
          <span className="text-slate-400 dark:text-slate-500">
            Available Balance: {balanceCents !== null ? formatPrice(balanceCents) : '—'}
          </span>
          {!activeLtr && selectedOption && (
            <span className="font-medium text-emerald-600">
              Auto-refunds if no SMS received in {selectedOption.service.rentMinutes}m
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
            disabled={renting || !selectedOption}
            className="flex flex-1 items-center justify-center gap-1.5 rounded-lg bg-indigo-600 py-2.5 text-sm font-medium text-white hover:bg-indigo-500 disabled:opacity-50"
          >
            {renting ? 'Renting…' : selectedOption ? `Get Number (${formatPrice(priceCents)}${activeLtr ? '/day' : ''})` : 'Get Number'}
          </button>
        </div>
        </div>
      </form>
    </Modal>
  );
}
