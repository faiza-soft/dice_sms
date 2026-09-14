import { Injectable, NotFoundException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { AdminAuditService } from './admin-audit.service';
import { CreateTestimonialDto } from './dto/create-testimonial.dto';
import { ListQueryDto, paginate } from '../common/dto/list-query.dto';
import { UpdateTestimonialDto } from './dto/update-testimonial.dto';

@Injectable()
export class AdminTestimonialsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AdminAuditService,
  ) {}

  async findAll({
    page = 1,
    limit = 20,
    search = '',
    status = '',
  }: ListQueryDto) {
    const trimmedSearch = (search ?? '').trim();
    const baseWhere: Prisma.TestimonialWhereInput = trimmedSearch
      ? {
          OR: [
            { name: { contains: trimmedSearch, mode: 'insensitive' } },
            { quote: { contains: trimmedSearch, mode: 'insensitive' } },
          ],
        }
      : {};
    const where: Prisma.TestimonialWhereInput = {
      ...baseWhere,
      ...(status === 'active'
        ? { isActive: true }
        : status === 'disabled'
          ? { isActive: false }
          : {}),
    };

    const [items, total, grouped] = await Promise.all([
      this.prisma.testimonial.findMany({
        where,
        orderBy: { createdAt: 'desc' },
        skip: (page - 1) * limit,
        take: limit,
      }),
      this.prisma.testimonial.count({ where }),
      this.prisma.testimonial.groupBy({
        by: ['isActive'],
        where: baseWhere,
        _count: { _all: true },
      }),
    ]);

    const active = grouped.find((g) => g.isActive)?._count._all ?? 0;
    const disabled = grouped.find((g) => !g.isActive)?._count._all ?? 0;
    const statusCounts = { all: active + disabled, active, disabled };

    return { ...paginate(items, total, page, limit), statusCounts };
  }

  async create(adminId: string, dto: CreateTestimonialDto) {
    const testimonial = await this.prisma.testimonial.create({ data: dto });
    await this.audit.log(adminId, 'testimonial.create', testimonial.id, {
      name: testimonial.name,
    });
    return testimonial;
  }

  async update(adminId: string, id: string, dto: UpdateTestimonialDto) {
    const existing = await this.prisma.testimonial.findUnique({
      where: { id },
    });
    if (!existing) throw new NotFoundException('Testimonial not found');

    const testimonial = await this.prisma.testimonial.update({
      where: { id },
      data: dto,
    });
    await this.audit.log(adminId, 'testimonial.update', id, { ...dto });
    return testimonial;
  }

  async remove(adminId: string, id: string) {
    const existing = await this.prisma.testimonial.findUnique({
      where: { id },
    });
    if (!existing) throw new NotFoundException('Testimonial not found');

    await this.prisma.testimonial.delete({ where: { id } });
    await this.audit.log(adminId, 'testimonial.delete', id, {
      name: existing.name,
    });
    return { id };
  }
}
