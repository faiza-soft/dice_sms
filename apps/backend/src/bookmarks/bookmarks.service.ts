import { Injectable, NotFoundException } from '@nestjs/common';
import { Service } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { pickFamilyPrimary } from '../services/family';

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
    // One entry per brand, under the code the catalog currently shows for it:
    // which member stands for a family changes as providers come and go, and
    // a bookmark on one that's switched off couldn't be rented from.
    const familyKeys = rows
      .map((r) => r.service.familyKey)
      .filter((key): key is string => key !== null);
    const members = familyKeys.length
      ? await this.prisma.service.findMany({
          where: { familyKey: { in: familyKeys }, isActive: true },
        })
      : [];
    const shown = new Map<string, Service>();
    for (const { service } of rows) {
      const family = members.filter(
        (m) => service.familyKey !== null && m.familyKey === service.familyKey,
      );
      const current = family.length ? pickFamilyPrimary(family) : service;
      if (current.isActive) shown.set(current.id, current);
    }
    return [...shown.values()].map((service) => ({
      code: service.code,
      name: service.name,
      priceCents: service.basePriceCents,
      ltrDailyPriceCents: service.ltrDailyPriceCents,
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
        // The whole brand — the bookmark may be stored on another member.
        where: {
          userId,
          ...(service.familyKey
            ? { service: { familyKey: service.familyKey } }
            : { serviceId: service.id }),
        },
      });
    }
    return this.findForUser(userId);
  }
}
