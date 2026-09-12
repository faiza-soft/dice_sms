import { Injectable } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { AdminAuditService } from './admin-audit.service';
import { UpdateBannerDto } from './dto/update-banner.dto';

const SINGLETON_ID = 'singleton';

@Injectable()
export class AdminCmsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AdminAuditService,
  ) {}

  getBanner() {
    return this.prisma.announcementBanner.upsert({
      where: { id: SINGLETON_ID },
      update: {},
      create: { id: SINGLETON_ID },
    });
  }

  async updateBanner(adminId: string, dto: UpdateBannerDto) {
    const banner = await this.prisma.announcementBanner.upsert({
      where: { id: SINGLETON_ID },
      update: { message: dto.message, isEnabled: dto.isEnabled },
      create: {
        id: SINGLETON_ID,
        message: dto.message,
        isEnabled: dto.isEnabled,
      },
    });
    await this.audit.log(adminId, 'cms.banner.update', SINGLETON_ID, {
      isEnabled: dto.isEnabled,
    });
    return banner;
  }
}
