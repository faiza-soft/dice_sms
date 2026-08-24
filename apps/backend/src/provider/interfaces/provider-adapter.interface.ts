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
  getBalanceCents(): Promise<number>;
  getNumber(params: RentNumberParams): Promise<RentedNumber>;
  getStatus(providerActivationId: string): Promise<ProviderStatusResult>;
  cancel(providerActivationId: string): Promise<void>;
}

export const PROVIDER_ADAPTER = Symbol('PROVIDER_ADAPTERS');
