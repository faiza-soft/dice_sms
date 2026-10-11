import { Injectable } from '@nestjs/common';
import {
  ProviderAdapter,
  ProviderCatalogEntry,
  ProviderStatusResult,
  RentNumberParams,
  RentedNumber,
} from '../interfaces/provider-adapter.interface';

/**
 * A small fixed set of common service names — purely so the admin "Add
 * Service" catalog picker has something to select from instead of falling
 * back to manual name/code entry for mock, matching the picker UX every
 * real provider gets. Not a "never invent" violation the way a fabricated
 * customer-facing stock number would be: mock is already 100% fake data
 * end to end (fake numbers, fake codes, a fake $10,000 balance above) — this
 * is just more of the same fakeness, for the same dev/testing purpose.
 */
const MOCK_CATALOG: ProviderCatalogEntry[] = [
  {
    providerServiceCode: 'whatsapp',
    shortTermAvailable: 999,
    wholesaleCostCents: 45,
  },
  {
    providerServiceCode: 'telegram',
    shortTermAvailable: 999,
    wholesaleCostCents: 30,
  },
  {
    providerServiceCode: 'google',
    shortTermAvailable: 999,
    wholesaleCostCents: 25,
  },
  {
    providerServiceCode: 'discord',
    shortTermAvailable: 999,
    wholesaleCostCents: 35,
  },
  {
    providerServiceCode: 'facebook',
    shortTermAvailable: 999,
    wholesaleCostCents: 40,
  },
  {
    providerServiceCode: 'instagram',
    shortTermAvailable: 999,
    wholesaleCostCents: 38,
  },
];

/**
 * In-memory fake provider — no network calls, no cost. Used when
 * PROVIDER_MODE=mock (the Docker Compose default until real SMS-Man/5sim
 * API keys are configured in .env), so the full rent → poll → receive flow
 * can be built and demoed without spending real money.
 *
 * Behavior: returns a fake +1 number immediately, then "delivers" a random
 * 6-digit code after a few status polls to simulate real-world latency.
 */
@Injectable()
export class MockProviderAdapter implements ProviderAdapter {
  readonly name = 'mock';
  // Dev/testing double, no real provider-side constraint to model — allowed
  // to simulate an LTR-capable provider so the long-term rental flow stays
  // testable end to end without needing a real LTR-supporting account.
  readonly supportsLongTerm = true;
  private readonly pollCounts = new Map<string, number>();
  private readonly RECEIVE_AFTER_POLLS = 3;

  async getBalanceCents(_accountId: string): Promise<number> {
    return 10_000_00; // $10,000 fake balance
  }

  async getNumber(
    _accountId: string,
    _params: RentNumberParams,
  ): Promise<RentedNumber> {
    const id = `mock_${Date.now()}_${Math.floor(Math.random() * 1e6)}`;
    const phoneNumber = `1${Math.floor(2000000000 + Math.random() * 999999999)}`;
    this.pollCounts.set(id, 0);
    return { providerActivationId: id, phoneNumber, costCents: 0 };
  }

  async getStatus(
    _accountId: string,
    providerActivationId: string,
  ): Promise<ProviderStatusResult> {
    const polls = (this.pollCounts.get(providerActivationId) ?? 0) + 1;
    this.pollCounts.set(providerActivationId, polls);

    if (polls < this.RECEIVE_AFTER_POLLS) {
      return { status: 'waiting', code: null };
    }

    const code = String(Math.floor(100000 + Math.random() * 900000));
    return {
      status: 'received',
      code,
      fullText: `Your verification code is ${code}`,
    };
  }

  async cancel(
    _accountId: string,
    providerActivationId: string,
  ): Promise<void> {
    this.pollCounts.delete(providerActivationId);
  }

  async getServiceCatalog(_accountId: string): Promise<ProviderCatalogEntry[]> {
    return MOCK_CATALOG;
  }
}
