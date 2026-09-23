import { Injectable } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';

@Injectable()
export class TestimonialsService {
  constructor(private readonly prisma: PrismaService) {}

  findAllActive() {
    return this.prisma.testimonial.findMany({
      where: { isActive: true },
      orderBy: { sortOrder: 'asc' },
      // Defense-in-depth — this is a small, admin-curated table today, but
      // this public, unpaginated endpoint had no ceiling at all.
      take: 500,
    });
  }
}
