import { Injectable, Logger, NotFoundException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { ProviderAccount } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { ProviderAdapter } from './interfaces/provider-adapter.interface';
import { DurianRcsAdapter } from './adapters/durianrcs.adapter';
import { GetatextAdapter } from './adapters/getatext.adapter';
import { MockProviderAdapter } from './adapters/mock.adapter';
import { SmsManAdapter } from './adapters/sms-man.adapter';
import { TellabotAdapter } from './adapters/tellabot.adapter';

export interface ProviderCandidate {
  adapter: ProviderAdapter;
  account: ProviderAccount;
}

/**
 * Resolves which ProviderAdapter(s) actually fulfil a rental. Two entry
 * points, deliberately different:
 *  - getAvailable() — every ProviderAccount row with isActive true, newest
 *    first, each paired with its adapter, for rentals.service.ts to try in
 *    order at *creation* time (real automatic failover: it moves to the
 *    next candidate only if the current one's getNumber() call itself
 *    throws — see rentals.service.ts). Newest-first rather than an
 *    admin-set priority number: with a small, fixed set of possible
 *    providers (one per coded adapter), a manual ranking was more UI
 *    complexity than the system needs — see the "Add Provider" plan.
 *  - getByProviderName() — resolves the adapter for one specific,
 *    already-fulfilled rental's provider (looked up by its
 *    ProviderAccount.providerName, not the account id), for polling/
 *    cancelling it later. This must NEVER fall back to "whatever is primary
 *    right now": once isActive can make multiple providers legitimately
 *    live at once, a rental created via provider A has to keep being
 *    polled against provider A even if provider B becomes primary in the
 *    meantime.
 *
 * PROVIDER_MODE remains a deploy-time override (and the fallback when the
 * database has no active provider accounts at all, e.g. a fresh/unseeded
 * environment) — see docs/COMPLETE_SOFTWARE_DOCUMENTATION.md BR-030/C-29,
 * which this closes: ProviderAccount.isActive now actually drives routing
 * instead of being a display-only admin toggle.
 */
@Injectable()
export class ProviderRouterService {
  private readonly logger = new Logger(ProviderRouterService.name);
  private readonly adaptersByName: Record<string, ProviderAdapter>;
  private readonly fallbackAdapter: ProviderAdapter;

  constructor(
    private readonly config: ConfigService,
    private readonly prisma: PrismaService,
    mockAdapter: MockProviderAdapter,
    smsManAdapter: SmsManAdapter,
    tellabotAdapter: TellabotAdapter,
    getatextAdapter: GetatextAdapter,
    durianRcsAdapter: DurianRcsAdapter,
  ) {
    this.adaptersByName = {
      [mockAdapter.name]: mockAdapter,
      [smsManAdapter.name]: smsManAdapter,
      [tellabotAdapter.name]: tellabotAdapter,
      [getatextAdapter.name]: getatextAdapter,
      [durianRcsAdapter.name]: durianRcsAdapter,
    };
    const mode = this.config.get<string>('PROVIDER_MODE', 'mock');
    const adaptersByMode: Record<string, ProviderAdapter> = {
      mock: mockAdapter,
      live: smsManAdapter,
      tellabot: tellabotAdapter,
    };
    this.fallbackAdapter = adaptersByMode[mode] ?? mockAdapter;
    this.logger.log(
      `Provider router: PROVIDER_MODE="${mode}" (fallback adapter: ${this.fallbackAdapter.name})`,
    );
  }

  /** Candidates to try, in order, for a brand-new rental — most-recently-added Active provider first. */
  async getAvailable(): Promise<ProviderCandidate[]> {
    const accounts = await this.prisma.providerAccount.findMany({
      where: { isActive: true },
      orderBy: { createdAt: 'desc' },
      // Defense-in-depth — this is an admin-curated table today (a handful
      // of accounts by design), but this hot per-rental-attempt query had
      // no ceiling at all.
      take: 500,
    });

    const resolved = accounts
      .map((account) => ({
        adapter: this.adaptersByName[account.providerName],
        account,
      }))
      .filter((c): c is ProviderCandidate => Boolean(c.adapter));

    if (resolved.length > 0) return resolved;

    // No active ProviderAccount row matches a known adapter — fall back to
    // PROVIDER_MODE rather than failing every rental outright.
    const fallbackAccount = await this.prisma.providerAccount.findFirst({
      where: { providerName: this.fallbackAdapter.name },
    });
    if (!fallbackAccount) {
      throw new NotFoundException(
        `No ProviderAccount row exists for fallback provider "${this.fallbackAdapter.name}"`,
      );
    }
    this.logger.warn(
      'No active ProviderAccount rows resolved to a known adapter — using PROVIDER_MODE fallback',
    );
    return [{ adapter: this.fallbackAdapter, account: fallbackAccount }];
  }

  /** Resolves the adapter that must be used for an already-created rental — see class docstring. */
  getByProviderName(providerName: string): ProviderAdapter {
    const adapter = this.adaptersByName[providerName];
    if (!adapter)
      throw new NotFoundException(
        `No adapter registered for provider "${providerName}"`,
      );
    return adapter;
  }

  /**
   * Every providerName a ProviderAccount row could ever meaningfully have —
   * one entry per coded adapter (mock/sms-man/tellabot/getatext today).
   * Single source of truth for both the admin "Add Provider" flow's
   * create-time validation and its "which providers are left to add"
   * lookup, instead of hardcoding this list a second time elsewhere.
   */
  getKnownProviderNames(): string[] {
    return Object.keys(this.adaptersByName);
  }
}
