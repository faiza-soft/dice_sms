import { Injectable } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';

@Injectable()
export class BannerService {
  constructor(private readonly prisma: PrismaService) {}

  async getPublicBanner() {
    const banner = await this.prisma.announcementBanner.findUnique({
      where: { id: 'singleton' },
    });
    return {
      message: banner?.message ?? '',
      isEnabled: banner?.isEnabled ?? false,
    };
  }
}
