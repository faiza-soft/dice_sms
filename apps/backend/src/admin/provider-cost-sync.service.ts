import { Injectable, Logger } from '@nestjs/common';
import { Interval } from '@nestjs/schedule';
import { PrismaService } from '../prisma/prisma.service';
import { ProviderRouterService } from '../provider/provider-router.service';
import { ServicePricingService } from './service-pricing.service';

export const COST_SYNC_INTERVAL_MS = 5 * 60 * 1000;
/** Durian has one stock call per service, so this runs slower than the catalogue sync. */
export const STOCK_SYNC_INTERVAL_MS = 15 * 60 * 1000;
const STOCK_SYNC_CONCURRENCY = 8;

export interface CostSyncResult {
  costsUpdated: number;
  stockUpdated: number;
  servicesRepriced: number;
  servicesPaused: number;
  servicesResumed: number;
}

/**
 * Pulls each active provider's catalog and keeps two things current:
 *  - ProviderServiceMap.providerCostCents (then the sell price follows, see
 *    ServicePricingService: cheapest active cost + margin).
 *  - ProviderServiceMap.stockCount, then the service's on/off state: a service
 *    is switched off (stockPaused) when no active provider has stock, and back
 *    on when stock returns. Admin-deactivated services are never touched.
 *
 * Only providers whose adapter exposes a live catalog are touched (getatext,
 * tellabot). Durian reports no price, so its cost stays admin-set; its stock
 * is recorded as null and treated as available.
 *
 * Off unless PROVIDER_COST_SYNC_ENABLED=true: enabling it changes live prices
 * and service visibility, so it is an explicit deploy decision.
 */
@Injectable()
export class ProviderCostSyncService {
  private readonly logger = new Logger(ProviderCostSyncService.name);
  private running = false;
  private stockRunning = false;

  constructor(
    private readonly prisma: PrismaService,
    private readonly router: ProviderRouterService,
    private readonly pricing: ServicePricingService,
  ) {}

  @Interval(COST_SYNC_INTERVAL_MS)
  async tick(): Promise<void> {
    if (process.env.PROVIDER_COST_SYNC_ENABLED !== 'true') return;
    if (this.running) return;
    this.running = true;
    try {
      await this.runOnce();
    } catch (err) {
      this.logger.error(`Cost sync failed: ${(err as Error).message}`);
    } finally {
      this.running = false;
    }
  }

  /**
   * Stock sync for providers whose stock is per-service and per-country
   * (today: Durian, via getCountryList). Off unless PROVIDER_STOCK_SYNC_ENABLED=true.
   * Enabling it can switch many services off on the first run if their
   * provider has no stock — check the count before turning it on.
   */
  @Interval(STOCK_SYNC_INTERVAL_MS)
  async stockTick(): Promise<void> {
    if (process.env.PROVIDER_STOCK_SYNC_ENABLED !== 'true') return;
    if (this.stockRunning) return;
    this.stockRunning = true;
    try {
      await this.runStockSync();
    } catch (err) {
      this.logger.error(`Stock sync failed: ${(err as Error).message}`);
    } finally {
      this.stockRunning = false;
    }
  }

  async runStockSync(): Promise<{
    checked: number;
    updated: number;
    paused: number;
    resumed: number;
    errors: number;
  }> {
    const candidates = await this.router.getAvailable();
    const touchedServiceIds = new Set<string>();
    let checked = 0;
    let updated = 0;
    let errors = 0;

    for (const { adapter, account } of candidates) {
      if (!adapter.getCountryList) continue;

      let mappings: {
        id: string;
        serviceId: string;
        providerServiceCode: string;
        stockCount: number | null;
      }[];
      try {
        mappings = await this.prisma.providerServiceMap.findMany({
          where: { providerAccountId: account.id },
          select: {
            id: true,
            serviceId: true,
            providerServiceCode: true,
            stockCount: true,
          },
        });
      } catch (err) {
        this.logger.warn(
          `Mapping lookup failed for ${account.providerName}: ${(err as Error).message}`,
        );
        continue;
      }

      for (let i = 0; i < mappings.length; i += STOCK_SYNC_CONCURRENCY) {
        const batch = mappings.slice(i, i + STOCK_SYNC_CONCURRENCY);
        await Promise.all(
          batch.map(async (m) => {
            try {
              const list = await adapter.getCountryList!(
                account.id,
                m.providerServiceCode,
              );
              const us = list.find((c) => c.code === 'us');
              const stock = us?.availableCount ?? 0;
              checked++;
              if (stock !== m.stockCount) {
                await this.prisma.providerServiceMap.update({
                  where: { id: m.id },
                  data: { stockCount: stock },
                });
                updated++;
                touchedServiceIds.add(m.serviceId);
              }
            } catch (err) {
              // Keep the last known stock on a failed lookup — a timeout is not "out of stock".
              errors++;
              this.logger.warn(
                `Stock lookup failed for ${account.providerName}:${m.providerServiceCode}: ${(err as Error).message}`,
              );
            }
          }),
        );
      }
    }

    let paused = 0;
    let resumed = 0;
    for (const serviceId of touchedServiceIds) {
      try {
        const result = await this.applyStockRule(serviceId, { silent: true });
        if (result === 'paused') paused++;
        if (result === 'resumed') resumed++;
      } catch (err) {
        this.logger.warn(
          `Stock-rule update failed for service ${serviceId}: ${(err as Error).message}`,
        );
      }
    }

    this.logger.log(
      `Stock sync: ${checked} checked, ${updated} changed, ${paused} paused, ${resumed} resumed, ${errors} errors`,
    );
    if (paused + resumed > 0) {
      await this.pricing.notifyAdmins('SERVICE_STOCK_CHANGED', {
        title: 'Stock sync',
        body: `${paused} service(s) paused, ${resumed} resumed after a stock sync.`,
        meta: { checked, updated, paused, resumed, errors },
      });
    }
    return { checked, updated, paused, resumed, errors };
  }

  async runOnce(): Promise<CostSyncResult> {
    const candidates = await this.router.getAvailable();
    const touchedServiceIds = new Set<string>();
    let costsUpdated = 0;
    let stockUpdated = 0;
    const soldAtLoss: string[] = [];

    for (const { adapter, account } of candidates) {
      if (!adapter.getServiceCatalog) continue;
      if (adapter.isCatalogLive && !(await adapter.isCatalogLive(account.id))) {
        continue;
      }

      let catalog;
      try {
        catalog = await adapter.getServiceCatalog(account.id);
      } catch (err) {
        this.logger.warn(
          `Catalog fetch failed for ${account.providerName}: ${(err as Error).message}`,
        );
        continue;
      }
      if (!Array.isArray(catalog)) continue;

      let mappings;
      try {
        mappings = await this.prisma.providerServiceMap.findMany({
          where: { providerAccountId: account.id },
          select: {
            id: true,
            serviceId: true,
            providerServiceCode: true,
            providerCostCents: true,
            customPriceCents: true,
            stockCount: true,
          },
        });
      } catch (err) {
        this.logger.warn(
          `Mapping lookup failed for ${account.providerName}, skipping this provider this run: ${(err as Error).message}`,
        );
        continue;
      }
      const byCode = new Map(mappings.map((m) => [m.providerServiceCode, m]));

      for (const entry of catalog) {
        const mapping = byCode.get(entry.providerServiceCode);
        if (!mapping) continue;

        // Each entry's two writes are independent and best-effort: one bad
        // row (a stale id, a constraint hit) shouldn't stop every other
        // service in this same provider's catalog from syncing.
        try {
          const newCost =
            typeof entry.wholesaleCostCents === 'number' &&
            entry.wholesaleCostCents > 0
              ? entry.wholesaleCostCents
              : null;
          if (newCost !== null && newCost !== mapping.providerCostCents) {
            await this.prisma.providerServiceMap.update({
              where: { id: mapping.id },
              data: { providerCostCents: newCost },
            });
            costsUpdated++;
            touchedServiceIds.add(mapping.serviceId);
            // Only when it crosses the line, so it isn't repeated every tick.
            if (
              mapping.customPriceCents != null &&
              newCost > mapping.customPriceCents &&
              mapping.providerCostCents <= mapping.customPriceCents
            ) {
              soldAtLoss.push(entry.providerServiceCode);
            }
          }

          const newStock = entry.shortTermAvailable;
          if (typeof newStock === 'number' && newStock !== mapping.stockCount) {
            await this.prisma.providerServiceMap.update({
              where: { id: mapping.id },
              data: { stockCount: newStock },
            });
            stockUpdated++;
            touchedServiceIds.add(mapping.serviceId);
          }
        } catch (err) {
          this.logger.warn(
            `Cost/stock update failed for ${account.providerName}:${entry.providerServiceCode}: ${(err as Error).message}`,
          );
        }
      }
    }

    let servicesRepriced = 0;
    let servicesPaused = 0;
    let servicesResumed = 0;
    for (const serviceId of touchedServiceIds) {
      // One service's re-pricing or stock-rule failure must not stop the
      // rest of the touched set from being processed this run — same
      // reasoning as the per-entry try/catch above.
      try {
        const price = await this.pricing.syncSellPrice(serviceId, {
          silent: true,
        });
        if (price.changed) servicesRepriced++;

        const stock = await this.applyStockRule(serviceId, { silent: true });
        if (stock === 'paused') servicesPaused++;
        if (stock === 'resumed') servicesResumed++;
      } catch (err) {
        this.logger.warn(
          `Repricing/stock-rule failed for service ${serviceId}: ${(err as Error).message}`,
        );
      }
    }

    if (costsUpdated + stockUpdated > 0) {
      this.logger.log(
        `Cost sync: ${costsUpdated} cost(s), ${stockUpdated} stock value(s) updated; ` +
          `${servicesRepriced} price(s) changed, ${servicesPaused} paused, ${servicesResumed} resumed`,
      );
    }
    if (soldAtLoss.length > 0) {
      await this.pricing.notifyAdmins('SERVICE_PRICE_CHANGED', {
        title: 'Custom price below provider cost',
        body: `${soldAtLoss.length} service(s) now cost more than the custom price you set, so each rental loses money: ${soldAtLoss.slice(0, 10).join(', ')}${soldAtLoss.length > 10 ? ', …' : ''}.`,
        meta: { codes: soldAtLoss.slice(0, 100) },
      });
    }
    // Two separate summaries, not one combined one — keeps each under the
    // notification type its own badge/filtering logic expects, the same
    // way resyncAllPrices' single SERVICE_PRICE_CHANGED summary does for
    // price alone.
    if (servicesRepriced > 0) {
      await this.pricing.notifyAdmins('SERVICE_PRICE_CHANGED', {
        title: 'Catalog sync: prices updated',
        body: `${servicesRepriced} service price(s) changed from a provider catalog sync.`,
        meta: { costsUpdated, stockUpdated, servicesRepriced },
      });
    }
    if (servicesPaused + servicesResumed > 0) {
      await this.pricing.notifyAdmins('SERVICE_STOCK_CHANGED', {
        title: 'Catalog sync: stock changed',
        body: `${servicesPaused} service(s) paused, ${servicesResumed} resumed from a provider catalog sync.`,
        meta: { costsUpdated, stockUpdated, servicesPaused, servicesResumed },
      });
    }
    return {
      costsUpdated,
      stockUpdated,
      servicesRepriced,
      servicesPaused,
      servicesResumed,
    };
  }

  /**
   * Switches a service off when no active provider has stock, and on again
   * when stock returns. Returns what changed, or null when nothing did.
   *
   * A service with zero active provider mappings (every mapped provider is
   * deactivated) is treated exactly like zero stock — nothing can fulfil it
   * right now either way. Previously this case returned early and left the
   * service looking active with no way to actually rent it; see
   * reevaluateServicesForProvider, which calls this for every affected
   * service whenever a provider's isActive flag changes, so that gap can't
   * sit unnoticed until the next catalog sync.
   *
   * `silent: true` skips the per-service notifyAdmins call — every caller
   * here loops over potentially many services in one pass (a catalog sync
   * tick, or a provider with hundreds of mapped services toggled off) and
   * sends its own single summary notification instead — see
   * syncSellPrice's own comment for the flooding incident this mirrors.
   */
  async applyStockRule(
    serviceId: string,
    options: { silent?: boolean } = {},
  ): Promise<'paused' | 'resumed' | null> {
    const service = await this.prisma.service.findUnique({
      where: { id: serviceId },
      select: { id: true, name: true, isActive: true, stockPaused: true },
    });
    if (!service) return null;

    const mappings = await this.prisma.providerServiceMap.findMany({
      where: { serviceId, providerAccount: { isActive: true } },
      select: { stockCount: true },
    });

    const hasStock =
      mappings.length > 0 &&
      mappings.some((m) => m.stockCount === null || m.stockCount > 0);

    if (!hasStock && service.isActive) {
      await this.prisma.service.update({
        where: { id: serviceId },
        data: { isActive: false, stockPaused: true },
      });
      if (!options.silent) {
        await this.pricing.notifyAdmins('SERVICE_STOCK_CHANGED', {
          title: `Out of stock: ${service.name}`,
          body: `No active provider has stock. The service was switched off.`,
          meta: { serviceId },
        });
      }
      return 'paused';
    }

    if (hasStock && service.stockPaused) {
      await this.prisma.service.update({
        where: { id: serviceId },
        data: { isActive: true, stockPaused: false },
      });
      if (!options.silent) {
        await this.pricing.notifyAdmins('SERVICE_STOCK_CHANGED', {
          title: `Back in stock: ${service.name}`,
          body: `Stock returned. The service was switched back on.`,
          meta: { serviceId },
        });
      }
      return 'resumed';
    }

    return null;
  }

  /**
   * Re-runs applyStockRule for every service mapped to one provider account.
   * Call this right after flipping a provider's isActive flag (activate,
   * deactivate, or the balance monitor auto-disabling one) — it's what
   * actually closes the "provider went inactive but its services still look
   * rentable" gap, independent of PROVIDER_COST_SYNC_ENABLED/the 5-minute
   * catalog-sync cron, which this provider-status change has nothing to do
   * with.
   */
  async reevaluateServicesForProvider(providerAccountId: string): Promise<{
    paused: number;
    resumed: number;
  }> {
    let mappings: { serviceId: string }[];
    try {
      mappings = await this.prisma.providerServiceMap.findMany({
        where: { providerAccountId },
        select: { serviceId: true },
      });
    } catch (err) {
      this.logger.warn(
        `Could not look up services for provider ${providerAccountId} to re-check them: ${(err as Error).message}`,
      );
      return { paused: 0, resumed: 0 };
    }
    let paused = 0;
    let resumed = 0;
    for (const { serviceId } of mappings) {
      // Keep re-checking the rest of this provider's services even if one
      // of them fails — this runs synchronously inside an admin's
      // activate/deactivate request (and the balance monitor), so it
      // should do as much of its job as it can rather than stopping at
      // the first bad row.
      try {
        const result = await this.applyStockRule(serviceId, { silent: true });
        if (result === 'paused') paused++;
        if (result === 'resumed') resumed++;
      } catch (err) {
        this.logger.warn(
          `Stock-rule re-check failed for service ${serviceId}: ${(err as Error).message}`,
        );
      }
    }
    // One summary instead of one notification per affected service — a
    // provider with hundreds of mapped services (Durian has ~2850) would
    // otherwise flood the admin notification list exactly like the catalog
    // sync incident syncSellPrice/applyStockRule's own comments describe.
    if (paused + resumed > 0) {
      await this.pricing.notifyAdmins('SERVICE_STOCK_CHANGED', {
        title: 'Provider status change',
        body: `${paused} service(s) paused, ${resumed} resumed after a provider's Active status changed.`,
        meta: { providerAccountId, paused, resumed },
      });
    }
    return { paused, resumed };
  }
}
