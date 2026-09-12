import { Injectable, NotFoundException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { AdminAuditService } from './admin-audit.service';
import { CreateFeatureDto } from './dto/create-feature.dto';
import { ListQueryDto, paginate } from '../common/dto/list-query.dto';
import { UpdateFeatureDto } from './dto/update-feature.dto';

@Injectable()
export class AdminFeaturesService {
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
    // Trimmed so a copy-pasted search with stray leading/trailing
    // whitespace still matches instead of silently returning nothing.
    const trimmedSearch = (search ?? '').trim();
    const baseWhere: Prisma.FeatureWhereInput = trimmedSearch
      ? {
          OR: [
            { title: { contains: trimmedSearch, mode: 'insensitive' } },
            { body: { contains: trimmedSearch, mode: 'insensitive' } },
          ],
        }
      : {};
    const where: Prisma.FeatureWhereInput = {
      ...baseWhere,
      ...(status === 'active'
        ? { isActive: true }
        : status === 'disabled'
          ? { isActive: false }
          : {}),
    };

    const [items, total, grouped] = await Promise.all([
      this.prisma.feature.findMany({
        where,
        orderBy: { createdAt: 'desc' },
        skip: (page - 1) * limit,
        take: limit,
      }),
      this.prisma.feature.count({ where }),
      this.prisma.feature.groupBy({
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

  async create(adminId: string, dto: CreateFeatureDto) {
    const feature = await this.prisma.feature.create({ data: dto });
    await this.audit.log(adminId, 'feature.create', feature.id, {
      title: feature.title,
    });
    return feature;
  }

  async update(adminId: string, id: string, dto: UpdateFeatureDto) {
    const existing = await this.prisma.feature.findUnique({ where: { id } });
    if (!existing) throw new NotFoundException('Feature not found');

    const feature = await this.prisma.feature.update({
      where: { id },
      data: dto,
    });
    await this.audit.log(adminId, 'feature.update', id, { ...dto });
    return feature;
  }

  async remove(adminId: string, id: string) {
    const existing = await this.prisma.feature.findUnique({ where: { id } });
    if (!existing) throw new NotFoundException('Feature not found');

    await this.prisma.feature.delete({ where: { id } });
    await this.audit.log(adminId, 'feature.delete', id, {
      title: existing.title,
    });
    return { id };
  }
}
