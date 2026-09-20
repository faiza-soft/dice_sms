import { Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';

@Injectable()
export class BookmarksService {
  constructor(private readonly prisma: PrismaService) {}

  async findForUser(userId: string): Promise<string[]> {
    const rows = await this.prisma.serviceBookmark.findMany({
      where: { userId },
      include: { service: true },
      orderBy: { createdAt: 'asc' },
    });
    return rows.map((r) => r.service.code);
  }

  /** Idempotent — bookmarking an already-bookmarked service is a harmless no-op, not a conflict. */
  async add(userId: string, serviceCode: string): Promise<string[]> {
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
  async remove(userId: string, serviceCode: string): Promise<string[]> {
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
