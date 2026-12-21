import { Injectable, Logger, NotFoundException } from '@nestjs/common';
import type { Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';

/** Automatic sell price = provider cost + this margin, in cents. */
export const SELL_MARGIN_CENTS = 10;

/** What a customer pays for one (service, provider) option: the admin's fixed price when set, otherwise cost + margin. */
export function sellPriceCents(mapping: {
  providerCostCents: number;
  customPriceCents?: number | null;
}): number {
  return (
    mapping.customPriceCents ?? mapping.providerCostCents + SELL_MARGIN_CENTS
  );
}

export interface SyncSellPriceResult {
  changed: boolean;
  basePriceCents: number | null;
}

/**
 * Keeps a service's customer price tied to its providers: it is the lowest
 * sellPriceCents() among the active ones.
 * Every real change notifies all admins (see notifyAdmins).
 */
@Injectable()
export class ServicePricingService {
  private readonly logger = new Logger(ServicePricingService.name);

  constructor(private readonly prisma: PrismaService) {}

  /**
   * Sets a provider's cost, hiddenFromCustomers flag and/or fixed sell price
   * for a service (each left alone when undefined), then re-derives the
   * service's price.
   */
  async setProviderCost(
    serviceId: string,
    providerAccountId: string,
    providerCostCents?: number,
    hiddenFromCustomers?: boolean,
    customPriceCents?: number | null,
  ): Promise<SyncSellPriceResult> {
    const mapping = await this.prisma.providerServiceMap.findUnique({
      where: { serviceId_providerAccountId: { serviceId, providerAccountId } },
    });
    if (!mapping) {
      throw new NotFoundException('This provider is not mapped to the service');
    }
    await this.prisma.providerServiceMap.update({
      where: { id: mapping.id },
      data: {
        ...(providerCostCents !== undefined && { providerCostCents }),
        ...(customPriceCents !== undefined && { customPriceCents }),
        ...(hiddenFromCustomers !== undefined && { hiddenFromCustomers }),
      },
    });
    return this.syncSellPrice(serviceId);
  }

  /**
   * Recomputes basePriceCents from the lowest-priced active mapping.
   *
   * `silent: true` skips the per-service notifyAdmins call — for a caller
   * that loops over many services in one pass (today: ProviderCostSyncService's
   * catalog-sync tick) and sends its own single summary notification
   * instead, same reasoning as resyncAllPrices' own comment. A real
   * incident caused this: the catalog-sync tick's first run called this
   * non-silently once per touched service — ~741 Tell A Bot mappings —
   * and flooded the admin notification list with tens of thousands of
   * rows in under two minutes. The single-service admin action
   * (setProviderCost) still wants its own notification, so this defaults
   * to false.
   */
  async syncSellPrice(
    serviceId: string,
    options: { silent?: boolean } = {},
  ): Promise<SyncSellPriceResult> {
    const service = await this.prisma.service.findUnique({
      where: { id: serviceId },
      select: { id: true, name: true, basePriceCents: true },
    });
    if (!service) {
      throw new NotFoundException('Service not found');
    }

    const mappings = await this.prisma.providerServiceMap.findMany({
      where: { serviceId, providerAccount: { isActive: true } },
      select: { providerCostCents: true, customPriceCents: true },
    });
    if (mappings.length === 0) {
      // No active provider carries this service — leave the price alone.
      return { changed: false, basePriceCents: service.basePriceCents };
    }

    const target = Math.min(...mappings.map(sellPriceCents));
    if (target === service.basePriceCents) {
      return { changed: false, basePriceCents: service.basePriceCents };
    }

    await this.prisma.service.update({
      where: { id: serviceId },
      data: { basePriceCents: target },
    });
    if (!options.silent) {
      await this.notifyAdmins('SERVICE_PRICE_CHANGED', {
        title: `Price changed: ${service.name}`,
        body: `Sell price ${service.basePriceCents} → ${target} cents.`,
        meta: { oldCents: service.basePriceCents, newCents: target },
      });
    }
    return { changed: true, basePriceCents: target };
  }

  /**
   * Recomputes basePriceCents for every active service in one pass —
   * catches drift that bypassed syncSellPrice's own per-service path
   * (e.g. a bulk `isActive` flip done directly in the database, or
   * SELL_MARGIN_CENTS changing after a service's price was last synced)
   * instead of needing it found one service at a time. Deliberately does
   * NOT call notifyAdmins per service like syncSellPrice does — hundreds
   * of individually-changed prices here would flood every admin's
   * notification list with one row each; one summary notification at the
   * end instead.
   *
   * dryRun computes and returns the exact same counts (and, for every row
   * that would change, its old/new price) without writing or notifying
   * anything — lets an admin see the real blast radius of a bulk price
   * mutation before committing to it, rather than the only way to check
   * being to run it for real.
   */
  async resyncAllPrices(dryRun = false): Promise<{
    checked: number;
    changed: number;
    dryRun: boolean;
    sample?: {
      code: string;
      name: string;
      oldCents: number;
      newCents: number;
    }[];
  }> {
    const services = await this.prisma.service.findMany({
      where: { isActive: true },
      select: { id: true, code: true, name: true, basePriceCents: true },
    });
    const serviceIds = services.map((s) => s.id);
    const mappings = await this.prisma.providerServiceMap.findMany({
      where: {
        serviceId: { in: serviceIds },
        providerAccount: { isActive: true },
      },
      select: {
        serviceId: true,
        providerCostCents: true,
        customPriceCents: true,
      },
    });
    const lowestPriceByService = new Map<string, number>();
    for (const m of mappings) {
      const price = sellPriceCents(m);
      const current = lowestPriceByService.get(m.serviceId);
      if (current === undefined || price < current) {
        lowestPriceByService.set(m.serviceId, price);
      }
    }

    let changed = 0;
    const sample: {
      code: string;
      name: string;
      oldCents: number;
      newCents: number;
    }[] = [];
    for (const s of services) {
      const target = lowestPriceByService.get(s.id);
      if (target === undefined || target === s.basePriceCents) continue;
      if (dryRun) {
        if (sample.length < 50) {
          sample.push({
            code: s.code,
            name: s.name,
            oldCents: s.basePriceCents,
            newCents: target,
          });
        }
        changed++;
        continue;
      }
      await this.prisma.service.update({
        where: { id: s.id },
        data: { basePriceCents: target },
      });
      changed++;
    }

    if (changed > 0 && !dryRun) {
      await this.notifyAdmins('SERVICE_PRICE_CHANGED', {
        title: 'Bulk price resync',
        body: `${changed} of ${services.length} active service price(s) corrected to match their providers' prices.`,
        meta: { checked: services.length, changed },
      });
    }
    return {
      checked: services.length,
      changed,
      dryRun,
      ...(dryRun && { sample }),
    };
  }

  /**
   * Sends one notification to every admin account. Deliberately never
   * throws: every caller here (syncSellPrice, applyStockRule, the balance
   * monitor) has already committed the real state change — a price, a
   * service's on/off state, a provider being disabled — before calling
   * this. Telling admins about it is strictly secondary, so a failure here
   * (bad notification data, a DB hiccup) must never look like the state
   * change itself failed, and must never stop a caller mid-loop from
   * moving on to its next service/provider. Same reasoning as the referral
   * commission try/catch in rentals.service.ts's resend().
   */
  async notifyAdmins(
    type:
      | 'SERVICE_PRICE_CHANGED'
      | 'SERVICE_STOCK_CHANGED'
      | 'PROVIDER_BALANCE_LOW',
    message: { title: string; body: string; meta?: Prisma.InputJsonObject },
  ): Promise<void> {
    try {
      const admins = await this.prisma.user.findMany({
        where: { role: 'admin', deletedAt: null },
        select: { id: true },
      });
      if (admins.length === 0) return;
      await this.prisma.notification.createMany({
        data: admins.map((a) => ({
          userId: a.id,
          type,
          title: message.title,
          body: message.body,
          meta: message.meta,
        })),
      });
    } catch (err) {
      this.logger.error(
        `Admin notification failed (${type}: "${message.title}") — the underlying change still stands: ${(err as Error).message}`,
      );
    }
  }
}
