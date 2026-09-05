export interface RentNumberParams {
  /** The provider-native service/application code — already resolved from
   *  ProviderServiceMap.providerServiceCode by the caller, never the
   *  internal odoSMS service id. */
  providerServiceCode: string;
  maxPriceCents?: number;
  areaCode?: string;
  carrier?: string;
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

export interface ProviderCatalogEntry {
  /** The provider's own service code/name — joined back to our Service via ProviderServiceMap.providerServiceCode, not used as a display value directly. */
  providerServiceCode: string;
  /** Short-term (one-time) number availability. Providers that document this call it "approximate", not a live-exact count — surface it as such, never as a precise number. */
  shortTermAvailable: number;
  /** Long-term rental availability, only for providers/services that distinguish it. */
  longTermAvailable?: number;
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
  getBalanceCents(): Promise<number>;
  getNumber(params: RentNumberParams): Promise<RentedNumber>;
  getStatus(providerActivationId: string): Promise<ProviderStatusResult>;
  cancel(providerActivationId: string): Promise<void>;
  /**
   * Real live-catalog query (service names/prices/available counts) — for
   * providers whose API supports it, e.g. Tell A Bot's `list_services`.
   * Optional: most providers (mock, sms-man) have no equivalent and simply
   * don't implement this. Callers must treat its absence, or a rejected
   * promise, as "no stock data available" — never fall back to a guess.
   */
  getServiceCatalog?(): Promise<ProviderCatalogEntry[]>;
}

export const PROVIDER_ADAPTER = Symbol('PROVIDER_ADAPTERS');
