import { Injectable } from '@nestjs/common';
import {
  ProviderAdapter,
  ProviderStatusResult,
  RentNumberParams,
  RentedNumber,
} from '../interfaces/provider-adapter.interface';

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
  private readonly pollCounts = new Map<string, number>();
  private readonly RECEIVE_AFTER_POLLS = 3;

  async getBalanceCents(_accountId: string): Promise<number> {
    return 10_000_00; // $10,000 fake balance
  }

  async getNumber(_accountId: string, _params: RentNumberParams): Promise<RentedNumber> {
    const id = `mock_${Date.now()}_${Math.floor(Math.random() * 1e6)}`;
    const phoneNumber = `1${Math.floor(2000000000 + Math.random() * 999999999)}`;
    this.pollCounts.set(id, 0);
    return { providerActivationId: id, phoneNumber, costCents: 0 };
  }

  async getStatus(_accountId: string, providerActivationId: string): Promise<ProviderStatusResult> {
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

  async cancel(_accountId: string, providerActivationId: string): Promise<void> {
    this.pollCounts.delete(providerActivationId);
  }
}
