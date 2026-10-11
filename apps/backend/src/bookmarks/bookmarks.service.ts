import { Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';

export interface BookmarkedService {
  code: string;
  name: string;
  priceCents: number;
  ltrDailyPriceCents: number | null;
  rentMinutes: number;
}

@Injectable()
export class BookmarksService {
  constructor(private readonly prisma: PrismaService) {}

  /**
   * Returns full service display data, not just the bare code list this
   * used to return — RentNumberModal's "Select Website" dropdown now lazy-
   * loads pages from GET /services/browse instead of being handed the
   * entire catalog up front, so its Bookmark quick-pick row can no longer
   * cross-reference a bookmarked code against a full in-memory services
   * list that doesn't exist there any more. The service row is already
   * fetched via `include` below either way.
   */
  async findForUser(userId: string): Promise<BookmarkedService[]> {
    const [rows, settings] = await Promise.all([
      this.prisma.serviceBookmark.findMany({
        where: { userId },
        include: { service: true },
        orderBy: { createdAt: 'asc' },
      }),
      // SiteSetting.defaultRentMinutes, not each row's own stale
      // Service.rentMinutes — see ServicesService.getDefaultRentMinutes()'s
      // doc comment for why.
      this.prisma.siteSetting.upsert({
        where: { id: 'singleton' },
        update: {},
        create: { id: 'singleton' },
      }),
    ]);
    return rows.map((r) => ({
      code: r.service.code,
      name: r.service.name,
      priceCents: r.service.basePriceCents,
      ltrDailyPriceCents: r.service.ltrDailyPriceCents,
      rentMinutes: settings.defaultRentMinutes,
    }));
  }

  /** Idempotent — bookmarking an already-bookmarked service is a harmless no-op, not a conflict. */
  async add(userId: string, serviceCode: string): Promise<BookmarkedService[]> {
    const service = await this.prisma.service.findUnique({
      where: { code: serviceCode },
    });
    if (!service) throw new NotFoundException('Service not found');
    await this.prisma.serviceBookmark.upsert({
      where: { userId_serviceId: { userId, serviceId: service.id } },
      create: { userId, serviceId: service.id },
      update: {},
    });
    return this.findForUser(userId);
  }

  /** deleteMany, not delete-by-id — removing a bookmark that's already gone (or a service that no longer exists) is a harmless no-op. */
  async remove(
    userId: string,
    serviceCode: string,
  ): Promise<BookmarkedService[]> {
    const service = await this.prisma.service.findUnique({
      where: { code: serviceCode },
    });
    if (service) {
      await this.prisma.serviceBookmark.deleteMany({
        where: { userId, serviceId: service.id },
      });
    }
    return this.findForUser(userId);
  }
}
