import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { ProviderAdapter } from './interfaces/provider-adapter.interface';
import { MockProviderAdapter } from './adapters/mock.adapter';
import { SmsManAdapter } from './adapters/sms-man.adapter';

/**
 * Selects which ProviderAdapter to use. At MVP this just picks the single
 * configured adapter (mock for local dev, SMS-Man once real keys exist).
 * Once 5sim/GrizzlySMS adapters land (docs/PROJECT_PLAN.md Phase "Security,
 * Multi-Provider Failover & Hardening"), this is where automatic failover
 * logic goes — try the primary, catch its error, fall back to the next
 * priority-ordered adapter — without RentalService ever knowing which
 * supplier actually served a given rental.
 */
@Injectable()
export class ProviderRouterService {
  private readonly logger = new Logger(ProviderRouterService.name);
  private readonly adapters: ProviderAdapter[];

  constructor(
    private readonly config: ConfigService,
    mockAdapter: MockProviderAdapter,
    smsManAdapter: SmsManAdapter,
  ) {
    const mode = this.config.get<string>('PROVIDER_MODE', 'mock');
    this.adapters = mode === 'mock' ? [mockAdapter] : [smsManAdapter];
    this.logger.log(`Provider router active in "${mode}" mode: ${this.adapters.map((a) => a.name).join(', ')}`);
  }

  /** Returns the current primary adapter. Failover across `this.adapters` lands in Phase 2. */
  getPrimary(): ProviderAdapter {
    return this.adapters[0];
  }
}
