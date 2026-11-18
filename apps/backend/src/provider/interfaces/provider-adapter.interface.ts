export interface RentNumberParams {
  /** The provider-native service/application code — already resolved from
   *  ProviderServiceMap.providerServiceCode by the caller, never the
   *  internal odoSMS service id. */
  providerServiceCode: string;
  maxPriceCents?: number;
  areaCode?: string;
  carrier?: string;
  /** Provider-native country code (e.g. SMS-Man's numeric country_id, Durian
   *  RCS's `cuy`) — only meaningful for adapters whose getNumber() reads it;
   *  others simply ignore it. Falls back to the adapter's own configured
   *  default when omitted. */
  countryCode?: string;
}

export interface RentedNumber {
  providerActivationId: string;
  phoneNumber: string;
  costCents: number;
  /** Provider-reported expiry, in seconds from now, when the provider
   *  returns one per-request (e.g. Tell A Bot's `till_expiration`). When
   *  present, RentalsService uses this instead of Service.rentMinutes to
   *  compute the rental's expiresAt. */
  expiresInSeconds?: number;
}

export type ProviderRentalStatus = 'waiting' | 'received' | 'cancelled';

export interface ProviderStatusResult {
  status: ProviderRentalStatus;
  code: string | null;
  fullText?: string;
}

export interface ProviderCountryEntry {
  code: string;
  name: string;
  /** Provider-reported, approximate stock for this country — never treat as an exact live count. */
  availableCount?: number;
}

export interface ProviderCatalogEntry {
  /** The provider's own service code/name — joined back to our Service via ProviderServiceMap.providerServiceCode, not used as a display value directly. */
  providerServiceCode: string;
  /** Short-term (one-time) number availability. Providers that document this call it "approximate", not a live-exact count — surface it as such, never as a precise number. */
  shortTermAvailable: number;
  /** Long-term rental availability, only for providers/services that distinguish it. */
  longTermAvailable?: number;
  /** Provider's own wholesale price per short-term rental, in cents — only present for providers whose catalog reports one. Never a retail suggestion; the admin sets retail price separately. */
  wholesaleCostCents?: number;
  /** Provider's own wholesale price per long-term-rental day, in cents, when reported. */
  ltrWholesaleCostCents?: number;
}

/**
 * One interface, one implementation per wholesale supplier. See
 * docs/ARCHITECTURE_DECISIONS.md ADR-003 — this exists from day one because
 * this market has already lost two major single-provider platforms
 * (SMS-Activate, DaisySMS) to the exact failure this abstraction prevents.
 */
export interface ProviderAdapter {
  readonly name: string;
  /** Minimum delay, in ms, the polling job should wait between status
   *  checks for this provider. Defaults to the global 3000ms interval
   *  (RentalsService/RentalPollingProcessor's POLL_INTERVAL_MS) when unset —
   *  set this only when a provider documents a stricter minimum
   *  (e.g. Tell A Bot recommends at least 15000ms). */
  readonly pollIntervalMs?: number;
  /**
   * False for a provider whose own numbers can't stay assigned to one
   * customer across days (e.g. Durian RCS releases a number automatically
   * 5 minutes after it's issued, per its own API docs) — long-term rentals
   * rely on the provider holding the number, not just DiceSMS's own daily
   * billing. Defaults to true when unset, so every provider written before
   * this flag existed (Tell A Bot, Getatext, SMS-Man, mock) keeps behaving
   * exactly as before. RentalsService.reserveNumber() skips a candidate for
   * an isLtr request when this is explicitly false, rather than silently
   * fulfilling a "long-term" rental from a provider that can't sustain it.
   */
  readonly supportsLongTerm?: boolean;
  /**
   * True for a provider whose getNumber() actually honours RentNumberParams.areaCode
   * by reserving a number from that specific area code — rather than silently
   * ignoring the field and returning any available number. Defaults to false/
   * undefined when unset, so a provider written before this flag existed is
   * never assumed to support area-code selection just because its getNumber()
   * happens to accept the field. Only set this true once the adapter's own
   * provider API documents and actually enforces area-code-scoped reservation
   * (today: Tell A Bot). Used by RentalsService.reserveNumber() to restrict
   * candidates to area-code-capable providers when a customer requests one.
   */
  readonly supportsAreaCode?: boolean;
  /**
   * Every method below takes `accountId` (a ProviderAccount.id) first —
   * since ProviderAccount.providerName is no longer unique (an admin can
   * add several accounts for the same coded provider, e.g. two Tell A Bot
   * resellers), a shared adapter instance can no longer assume there's only
   * ever one credential row for its own name. The caller always already has
   * the specific account in hand (from ProviderRouterService.getAvailable(),
   * or a Rental's own providerAccountId) — this just makes that explicit
   * instead of the adapter re-guessing which row to read.
   */
  getBalanceCents(accountId: string): Promise<number>;
  getNumber(accountId: string, params: RentNumberParams): Promise<RentedNumber>;
  getStatus(
    accountId: string,
    providerActivationId: string,
  ): Promise<ProviderStatusResult>;
  cancel(accountId: string, providerActivationId: string): Promise<void>;
  /**
   * Real live-catalog query (service names/prices/available counts) — for
   * providers whose API supports it, e.g. Tell A Bot's `list_services`.
   * Optional: most providers (mock, sms-man) have no equivalent and simply
   * don't implement this. Callers must treat its absence, or a rejected
   * promise, as "no stock data available" — never fall back to a guess.
   */
  getServiceCatalog?(accountId: string): Promise<ProviderCatalogEntry[]>;
  /**
   * Real live country list for a given service, when the provider's own API
   * supports discovering it (today: SMS-Man, Durian RCS). Optional — most
   * adapters (mock, Tell A Bot, Getatext) have no equivalent. Callers must
   * treat its absence, or a rejected promise, as "no country choice
   * available", never fall back to a guess.
   */
  getCountryList?(
    accountId: string,
    providerServiceCode: string,
  ): Promise<ProviderCountryEntry[]>;
  /**
   * True when getServiceCatalog() (and every other real API call this
   * adapter makes) has real credentials configured and would hit the real
   * provider — false means calls would fail/be meaningless right now (e.g.
   * env vars unset in this environment). Optional; only meaningful for
   * adapters implementing getServiceCatalog. Lets admin-only UI (the "Add
   * Service" catalog picker) fall back to clearly-labeled sample data
   * before credentials exist, without ever affecting real, customer-facing
   * data — anything reading getServiceCatalog() directly (e.g. the public
   * Services page's stock display) is untouched by this and always gets
   * real data or a real failure, never a demo substitute.
   */
  isCatalogLive?(accountId: string): Promise<boolean>;
}

export const PROVIDER_ADAPTER = Symbol('PROVIDER_ADAPTERS');
