import { Injectable } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';

const RESULTS_PER_GROUP = 5;

@Injectable()
export class SearchService {
  constructor(private readonly prisma: PrismaService) {}

  /**
   * Backs the dashboard TopBar's search box — was a dead `<input>` with no
   * handler at all until now. Two independent, cheap lookups rather than
   * one unified full-text search: services are public catalog data (name
   * or code match), rentals are scoped to the caller's own history (phone
   * number or service name match) — different tables, different access
   * rules, no reason to force them through one query.
   */
  async search(userId: string, query: string) {
    const q = query.trim();
    if (!q) return { services: [], rentals: [] };

    const [services, rentals] = await Promise.all([
      this.prisma.service.findMany({
        where: {
          isActive: true,
          OR: [
            { name: { contains: q, mode: 'insensitive' } },
            { code: { contains: q, mode: 'insensitive' } },
          ],
        },
        orderBy: { name: 'asc' },
        take: RESULTS_PER_GROUP,
        select: { code: true, name: true, basePriceCents: true },
      }),
      this.prisma.rental.findMany({
        where: {
          userId,
          OR: [
            { phoneNumber: { contains: q } },
            { service: { name: { contains: q, mode: 'insensitive' } } },
          ],
        },
        orderBy: { createdAt: 'desc' },
        take: RESULTS_PER_GROUP,
        include: { service: true },
      }),
    ]);

    return {
      services: services.map((s) => ({
        code: s.code,
        name: s.name,
        priceCents: s.basePriceCents,
      })),
      rentals: rentals.map((r) => ({
        id: r.id,
        phoneNumber: r.phoneNumber,
        serviceName: r.service.name,
        status: r.status,
      })),
    };
  }
}
