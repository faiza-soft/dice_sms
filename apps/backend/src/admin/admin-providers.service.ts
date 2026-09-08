import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { AdminAuditService } from './admin-audit.service';
import { ListQueryDto, paginate } from '../common/dto/list-query.dto';
import { ProviderRouterService } from '../provider/provider-router.service';
import type { ProviderCatalogEntry } from '../provider/interfaces/provider-adapter.interface';

/**
 * Sample data for the admin "Add Service" catalog picker, used only while a
 * catalog-capable provider (currently just Tell A Bot) has no real
 * credentials configured yet — see getCatalog() below. Deliberately never
 * read by anything customer-facing (the public Services page's stock
 * display calls adapter.getServiceCatalog() directly, not this).
 */
const DEMO_CATALOG_BY_PROVIDER: Record<string, ProviderCatalogEntry[]> = {
  tellabot: [
    {
      providerServiceCode: 'whatsapp',
      shortTermAvailable: 500,
      longTermAvailable: 50,
      wholesaleCostCents: 45,
    },
    {
      providerServiceCode: 'telegram',
      shortTermAvailable: 320,
      longTermAvailable: 30,
      wholesaleCostCents: 30,
    },
    {
      providerServiceCode: 'google',
      shortTermAvailable: 800,
      wholesaleCostCents: 25,
    },
    {
      providerServiceCode: 'discord',
      shortTermAvailable: 150,
      wholesaleCostCents: 35,
    },
    {
      providerServiceCode: 'facebook',
      shortTermAvailable: 260,
      wholesaleCostCents: 40,
    },
  ],
};

@Injectable()
export class AdminProvidersService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AdminAuditService,
    private readonly providerRouter: ProviderRouterService,
  ) {}

  // Never select apiKeyEncrypted here — both methods below return their
  // result directly in the API response (admin-providers.controller.ts).
  private readonly safeSelect = {
    id: true,
    providerName: true,
    liveBalanceCents: true,
    priority: true,
    isActive: true,
    healthStatus: true,
    createdAt: true,
  } as const;

  async findAll({
    page = 1,
    limit = 20,
    search = '',
    status = '',
  }: ListQueryDto) {
    // Trimmed so a copy-pasted search with stray leading/trailing
    // whitespace still matches instead of silently returning nothing.
    const trimmedSearch = (search ?? '').trim();
    const baseWhere: Prisma.ProviderAccountWhereInput = trimmedSearch
      ? { providerName: { contains: trimmedSearch, mode: 'insensitive' } }
      : {};
    const where: Prisma.ProviderAccountWhereInput = {
      ...baseWhere,
      ...(status === 'active'
        ? { isActive: true }
        : status === 'inactive'
          ? { isActive: false }
          : {}),
    };

    const [items, total, grouped] = await Promise.all([
      this.prisma.providerAccount.findMany({
        where,
        orderBy: { createdAt: 'desc' },
        select: this.safeSelect,
        skip: (page - 1) * limit,
        take: limit,
      }),
      this.prisma.providerAccount.count({ where }),
      this.prisma.providerAccount.groupBy({
        by: ['isActive'],
        where: baseWhere,
        _count: { _all: true },
      }),
    ]);

    const active = grouped.find((g) => g.isActive)?._count._all ?? 0;
    const inactive = grouped.find((g) => !g.isActive)?._count._all ?? 0;
    const statusCounts = { all: active + inactive, active, inactive };

    return { ...paginate(items, total, page, limit), statusCounts };
  }

  /** Manual failover: flip which provider(s) are active while automated failover (Phase 2) isn't proven yet. */
  async setActive(adminId: string, providerId: string, isActive: boolean) {
    const provider = await this.prisma.providerAccount.update({
      where: { id: providerId },
      data: { isActive },
      select: this.safeSelect,
    });
    await this.audit.log(adminId, 'provider.setActive', providerId, {
      isActive,
    });
    return provider;
  }

  /**
   * Powers the admin "Add Service" flow's provider-catalog picker: pick a
   * provider first, then a service from its real, live catalog, instead of
   * hand-typing the provider's own service code and wholesale cost. Only
   * providers whose adapter implements getServiceCatalog (currently Tell A
   * Bot) support this — others fall through to manual entry, which the
   * frontend already handles by catching this error.
   *
   * When the provider is catalog-capable but has no real credentials
   * configured yet (adapter.isCatalogLive() === false), this returns
   * clearly-flagged sample data instead of attempting/failing a real call —
   * lets the whole Add Service flow be built and demoed now, and switches
   * to real data automatically the moment real credentials are set,
   * without any further changes here.
   */
  async getCatalog(
    providerId: string,
  ): Promise<{ isDemo: boolean; entries: ProviderCatalogEntry[] }> {
    const account = await this.prisma.providerAccount.findUnique({
      where: { id: providerId },
    });
    if (!account) throw new NotFoundException('Provider not found');

    const adapter = this.providerRouter.getByProviderName(account.providerName);
    if (!adapter.getServiceCatalog) {
      throw new BadRequestException(
        `${account.providerName} doesn't support live catalog browsing — enter service details manually.`,
      );
    }

    if (adapter.isCatalogLive && !adapter.isCatalogLive()) {
      return {
        isDemo: true,
        entries: DEMO_CATALOG_BY_PROVIDER[account.providerName] ?? [],
      };
    }

    const entries = await adapter.getServiceCatalog();
    return { isDemo: false, entries };
  }
}
