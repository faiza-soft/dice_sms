import { Injectable, Logger } from '@nestjs/common';
import { Interval } from '@nestjs/schedule';
import { PrismaService } from '../prisma/prisma.service';
import { ProviderRouterService } from '../provider/provider-router.service';
import { ServicePricingService } from './service-pricing.service';
import { ProviderCostSyncService } from './provider-cost-sync.service';

export const BALANCE_CHECK_INTERVAL_MS = 5 * 60 * 1000;
/**
 * Fallback only, used if SiteSetting's singleton row somehow doesn't exist
 * yet (schema default otherwise covers this). The real, admin-tunable value
 * is SiteSetting.providerLowBalanceThresholdCents (Settings > General) —
 * read fresh each run so a change takes effect on the next tick, not after
 * a restart.
 */
export const LOW_BALANCE_THRESHOLD_CENTS = 500; // $5.00
const SINGLETON_ID = 'singleton';

export interface BalanceCheckResult {
  checked: number;
  disabled: number;
}

/**
 * Watches every active provider's own wallet balance and switches one off
 * the moment it can't realistically fund another rental — a provider that
 * runs dry mid-traffic fails every getNumber() call for every service it
 * carries, each one only surfacing as a one-off rental failure with no
 * single place that says why. This turns that into one clear signal.
 *
 * One-directional on purpose: this only ever disables a provider, never
 * re-enables one. Whatever balance threshold is restored, an admin tops it
 * up and flips Active back on themselves (same reasoning as
 * Service.stockPaused never auto-reactivating a service an admin disabled —
 * an automated process re-enabling something a human may have turned off
 * for an unrelated reason is the wrong default).
 *
 * On by default (unlike ProviderCostSyncService's PROVIDER_COST_SYNC_ENABLED
 * opt-in): this only ever turns things off, never changes a live price or a
 * provider's credentials, so the failure mode of a bug here is "an admin
 * has to flip a toggle back on," not "customers see a wrong price." Set
 * PROVIDER_BALANCE_MONITOR_ENABLED=false to disable it.
 */
@Injectable()
export class ProviderBalanceMonitorService {
  private readonly logger = new Logger(ProviderBalanceMonitorService.name);
  private running = false;

  constructor(
    private readonly prisma: PrismaService,
    private readonly router: ProviderRouterService,
    private readonly pricing: ServicePricingService,
    private readonly costSync: ProviderCostSyncService,
  ) {}

  @Interval(BALANCE_CHECK_INTERVAL_MS)
  async tick(): Promise<void> {
    if (process.env.PROVIDER_BALANCE_MONITOR_ENABLED === 'false') return;
    if (this.running) return;
    this.running = true;
    try {
      await this.runOnce();
    } catch (err) {
      this.logger.error(`Balance monitor failed: ${(err as Error).message}`);
    } finally {
      this.running = false;
    }
  }

  async runOnce(): Promise<BalanceCheckResult> {
    let thresholdCents = LOW_BALANCE_THRESHOLD_CENTS;
    try {
      const settings = await this.prisma.siteSetting.findUnique({
        where: { id: SINGLETON_ID },
        select: { providerLowBalanceThresholdCents: true },
      });
      if (settings) thresholdCents = settings.providerLowBalanceThresholdCents;
    } catch (err) {
      this.logger.warn(
        `Could not read the admin-set threshold, using the ${LOW_BALANCE_THRESHOLD_CENTS}-cent default: ${(err as Error).message}`,
      );
    }

    const candidates = await this.router.getAvailable();
    let checked = 0;
    let disabled = 0;

    for (const { adapter, account } of candidates) {
      let balanceCents: number;
      try {
        balanceCents = await adapter.getBalanceCents(account.id);
      } catch (err) {
        this.logger.warn(
          `Balance check failed for ${account.providerName}: ${(err as Error).message}`,
        );
        continue;
      }
      checked++;

      // Persist the fresh read regardless of outcome — previously this tick
      // only ever wrote to the DB when disabling a provider for low
      // balance, so the admin Providers page's "Live Balance" column only
      // ever changed when someone clicked its own manual sync button, even
      // though a real check was already happening here every 5 minutes.
      // Best-effort: a failure here shouldn't stop the low-balance check
      // below, which is this tick's actual safety purpose.
      try {
        await this.prisma.providerAccount.update({
          where: { id: account.id },
          data: { liveBalanceCents: balanceCents, healthStatus: 'healthy' },
        });
      } catch (err) {
        this.logger.warn(
          `Failed to persist the live balance for ${account.providerName}: ${(err as Error).message}`,
        );
      }

      if (balanceCents >= thresholdCents) continue;

      // One provider's disable sequence failing (DB hiccup mid-way) must
      // not stop the loop from checking every other active provider this
      // run — the next tick will simply catch this one again.
      try {
        await this.prisma.providerAccount.update({
          where: { id: account.id },
          data: { isActive: false },
        });
        const label = account.label
          ? `${account.label} (${account.providerName})`
          : account.providerName;
        await this.pricing.notifyAdmins('PROVIDER_BALANCE_LOW', {
          title: `Provider disabled: low balance — ${label}`,
          body: `Balance is ${(balanceCents / 100).toFixed(2)}, below the ${(thresholdCents / 100).toFixed(2)} threshold. Switched off automatically — top up and re-enable it from Providers.`,
          meta: { providerAccountId: account.id, balanceCents },
        });
        const { paused, resumed } =
          await this.costSync.reevaluateServicesForProvider(account.id);
        this.logger.warn(
          `${account.providerName} disabled for low balance (${balanceCents} cents) — ${paused} service(s) paused, ${resumed} already-paused service(s) found other stock`,
        );
        disabled++;
      } catch (err) {
        this.logger.error(
          `Failed to fully disable ${account.providerName} after a low-balance read: ${(err as Error).message}`,
        );
      }
    }

    return { checked, disabled };
  }
}
