import { Injectable, Logger, NotFoundException } from '@nestjs/common';
import type { Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';

/** Sell price = cheapest active provider's cost + this margin, in cents. */
export const SELL_MARGIN_CENTS = 10;

export interface SyncSellPriceResult {
  changed: boolean;
  basePriceCents: number | null;
}

/**
 * Keeps a service's customer price tied to its provider cost: sell price is
 * the cheapest active provider's providerCostCents plus SELL_MARGIN_CENTS.
 * Every real change notifies all admins (see notifyAdmins).
 */
@Injectable()
export class ServicePricingService {
  private readonly logger = new Logger(ServicePricingService.name);

  constructor(private readonly prisma: PrismaService) {}

  /**
   * Sets a provider's cost for a service (and, optionally, its
   * hiddenFromCustomers flag — see that field's own schema comment),
   * then re-derives the sell price.
   */
  async setProviderCost(
    serviceId: string,
    providerAccountId: string,
    providerCostCents: number,
    hiddenFromCustomers?: boolean,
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
        providerCostCents,
        ...(hiddenFromCustomers !== undefined && { hiddenFromCustomers }),
      },
    });
    return this.syncSellPrice(serviceId);
  }

  /** Recomputes basePriceCents from the cheapest active mapping. */
  async syncSellPrice(serviceId: string): Promise<SyncSellPriceResult> {
    const service = await this.prisma.service.findUnique({
      where: { id: serviceId },
      select: { id: true, name: true, basePriceCents: true },
    });
    if (!service) {
      throw new NotFoundException('Service not found');
    }

    const cheapest = await this.prisma.providerServiceMap.findFirst({
      where: { serviceId, providerAccount: { isActive: true } },
      orderBy: { providerCostCents: 'asc' },
    });
    if (!cheapest) {
      // No active provider carries this service — leave the price alone.
      return { changed: false, basePriceCents: service.basePriceCents };
    }

    const target = cheapest.providerCostCents + SELL_MARGIN_CENTS;
    if (target === service.basePriceCents) {
      return { changed: false, basePriceCents: service.basePriceCents };
    }

    await this.prisma.service.update({
      where: { id: serviceId },
      data: { basePriceCents: target },
    });
    await this.notifyAdmins('SERVICE_PRICE_CHANGED', {
      title: `Price changed: ${service.name}`,
      body: `Sell price ${service.basePriceCents} → ${target} cents (provider cost + ${SELL_MARGIN_CENTS}).`,
      meta: { oldCents: service.basePriceCents, newCents: target },
    });
    return { changed: true, basePriceCents: target };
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
