import { Injectable } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';

@Injectable()
export class FaqService {
  constructor(private readonly prisma: PrismaService) {}

  findAllActive() {
    return this.prisma.faqItem.findMany({
      where: { isActive: true },
      orderBy: [{ category: 'asc' }, { sortOrder: 'asc' }],
      // Defense-in-depth — this is a small, admin-curated table today, but
      // this public, unpaginated endpoint had no ceiling at all.
      take: 500,
    });
  }
}
