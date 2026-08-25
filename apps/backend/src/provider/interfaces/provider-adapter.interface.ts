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
}

export const PROVIDER_ADAPTER = Symbol('PROVIDER_ADAPTERS');
