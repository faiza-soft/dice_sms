import { Injectable } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { AdminAuditService } from './admin-audit.service';
import { ListQueryDto, paginate } from '../common/dto/list-query.dto';

@Injectable()
export class AdminProvidersService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AdminAuditService,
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

  async findAll({ page = 1, limit = 10, search = '' }: ListQueryDto) {
    const where: Prisma.ProviderAccountWhereInput = search
      ? { providerName: { contains: search, mode: 'insensitive' } }
      : {};

    const [items, total] = await Promise.all([
      this.prisma.providerAccount.findMany({
        where,
        orderBy: { priority: 'asc' },
        select: this.safeSelect,
        skip: (page - 1) * limit,
        take: limit,
      }),
      this.prisma.providerAccount.count({ where }),
    ]);

    return paginate(items, total, page, limit);
  }

  /** Manual failover: flip which provider(s) are active while automated failover (Phase 2) isn't proven yet. */
  async setActive(adminId: string, providerId: string, isActive: boolean) {
    const provider = await this.prisma.providerAccount.update({
      where: { id: providerId },
      data: { isActive },
      select: this.safeSelect,
    });
    await this.audit.log(adminId, 'provider.setActive', providerId, { isActive });
    return provider;
  }
}
