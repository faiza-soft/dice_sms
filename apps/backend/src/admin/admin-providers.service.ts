import { Injectable } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { AdminAuditService } from './admin-audit.service';

@Injectable()
export class AdminProvidersService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AdminAuditService,
  ) {}

  findAll() {
    return this.prisma.providerAccount.findMany({ orderBy: { priority: 'asc' } });
  }

  /** Manual failover: flip which provider(s) are active while automated failover (Phase 2) isn't proven yet. */
  async setActive(adminId: string, providerId: string, isActive: boolean) {
    const provider = await this.prisma.providerAccount.update({
      where: { id: providerId },
      data: { isActive },
    });
    await this.audit.log(adminId, 'provider.setActive', providerId, { isActive });
    return provider;
  }
}
