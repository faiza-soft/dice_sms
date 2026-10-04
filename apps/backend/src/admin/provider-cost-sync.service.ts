import { Injectable, Logger } from '@nestjs/common';
import { Interval } from '@nestjs/schedule';
import { PrismaService } from '../prisma/prisma.service';
import { ProviderRouterService } from '../provider/provider-router.service';
import { ServicePricingService } from './service-pricing.service';

export const COST_SYNC_INTERVAL_MS = 5 * 60 * 1000;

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

  async runOnce(): Promise<CostSyncResult> {
    const candidates = await this.router.getAvailable();
    const touchedServiceIds = new Set<string>();
    let costsUpdated = 0;
    let stockUpdated = 0;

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

      const mappings = await this.prisma.providerServiceMap.findMany({
        where: { providerAccountId: account.id },
        select: {
          id: true,
          serviceId: true,
          providerServiceCode: true,
          providerCostCents: true,
          stockCount: true,
        },
      });
      const byCode = new Map(mappings.map((m) => [m.providerServiceCode, m]));

      for (const entry of catalog) {
        const mapping = byCode.get(entry.providerServiceCode);
        if (!mapping) continue;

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
      }
    }

    let servicesRepriced = 0;
    let servicesPaused = 0;
    let servicesResumed = 0;
    for (const serviceId of touchedServiceIds) {
      const price = await this.pricing.syncSellPrice(serviceId);
      if (price.changed) servicesRepriced++;

      const stock = await this.applyStockRule(serviceId);
      if (stock === 'paused') servicesPaused++;
      if (stock === 'resumed') servicesResumed++;
    }

    if (costsUpdated + stockUpdated > 0) {
      this.logger.log(
        `Cost sync: ${costsUpdated} cost(s), ${stockUpdated} stock value(s) updated; ` +
          `${servicesRepriced} price(s) changed, ${servicesPaused} paused, ${servicesResumed} resumed`,
      );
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
   * A service with no active provider mapping is left alone.
   */
  async applyStockRule(
    serviceId: string,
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
    if (mappings.length === 0) return null;

    const hasStock = mappings.some(
      (m) => m.stockCount === null || m.stockCount > 0,
    );

    if (!hasStock && service.isActive) {
      await this.prisma.service.update({
        where: { id: serviceId },
        data: { isActive: false, stockPaused: true },
      });
      await this.pricing.notifyAdmins('SERVICE_STOCK_CHANGED', {
        title: `Out of stock: ${service.name}`,
        body: `No active provider has stock. The service was switched off.`,
        meta: { serviceId },
      });
      return 'paused';
    }

    if (hasStock && service.stockPaused) {
      await this.prisma.service.update({
        where: { id: serviceId },
        data: { isActive: true, stockPaused: false },
      });
      await this.pricing.notifyAdmins('SERVICE_STOCK_CHANGED', {
        title: `Back in stock: ${service.name}`,
        body: `Stock returned. The service was switched back on.`,
        meta: { serviceId },
      });
      return 'resumed';
    }

    return null;
  }
}
