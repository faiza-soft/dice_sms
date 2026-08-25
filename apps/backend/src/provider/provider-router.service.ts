import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { ProviderAdapter } from './interfaces/provider-adapter.interface';
import { MockProviderAdapter } from './adapters/mock.adapter';
import { SmsManAdapter } from './adapters/sms-man.adapter';
import { TellabotAdapter } from './adapters/tellabot.adapter';

/**
 * Selects which ProviderAdapter to use, once, at boot, from PROVIDER_MODE
 * ("mock" | "live" | "tellabot") — never re-evaluated per request and never
 * read from ProviderAccount.isActive/priority in the database (see
 * docs/COMPLETE_SOFTWARE_DOCUMENTATION.md §7 BR-030 and C-29 for why that
 * matters: the admin panel's provider active-toggle does NOT change this).
 * Once automatic failover lands, this is where it goes — try the primary,
 * catch its error, fall back to the next priority-ordered adapter — without
 * RentalService ever knowing which supplier actually served a given rental.
 */
@Injectable()
export class ProviderRouterService {
  private readonly logger = new Logger(ProviderRouterService.name);
  private readonly adapters: ProviderAdapter[];

  constructor(
    private readonly config: ConfigService,
    mockAdapter: MockProviderAdapter,
    smsManAdapter: SmsManAdapter,
    tellabotAdapter: TellabotAdapter,
  ) {
    const mode = this.config.get<string>('PROVIDER_MODE', 'mock');
    const adaptersByMode: Record<string, ProviderAdapter> = {
      mock: mockAdapter,
      live: smsManAdapter,
      tellabot: tellabotAdapter,
    };
    this.adapters = [adaptersByMode[mode] ?? mockAdapter];
    this.logger.log(`Provider router active in "${mode}" mode: ${this.adapters.map((a) => a.name).join(', ')}`);
  }

  /** Returns the current primary adapter. Failover across `this.adapters` lands in Phase 2. */
  getPrimary(): ProviderAdapter {
    return this.adapters[0];
  }
}
