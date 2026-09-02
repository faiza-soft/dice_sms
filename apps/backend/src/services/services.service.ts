import { Injectable } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';

@Injectable()
export class ServicesService {
  constructor(private readonly prisma: PrismaService) {}

  async findAllActive() {
    const services = await this.prisma.service.findMany({
      where: { isActive: true },
      orderBy: { name: 'asc' },
    });
    return services.map((s) => ({
      code: s.code,
      name: s.name,
      category: s.category,
      priceCents: s.basePriceCents,
      ltrDailyPriceCents: s.ltrDailyPriceCents,
      multipleSms: s.multipleSms,
      rentMinutes: s.rentMinutes,
    }));
  }
}
