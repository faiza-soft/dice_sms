import { Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { AdminAuditService } from './admin-audit.service';
import { CreateFeatureDto } from './dto/create-feature.dto';
import { UpdateFeatureDto } from './dto/update-feature.dto';

@Injectable()
export class AdminFeaturesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AdminAuditService,
  ) {}

  findAll() {
    return this.prisma.feature.findMany({ orderBy: { sortOrder: 'asc' } });
  }

  async create(adminId: string, dto: CreateFeatureDto) {
    const feature = await this.prisma.feature.create({ data: dto });
    await this.audit.log(adminId, 'feature.create', feature.id, { title: feature.title });
    return feature;
  }

  async update(adminId: string, id: string, dto: UpdateFeatureDto) {
    const existing = await this.prisma.feature.findUnique({ where: { id } });
    if (!existing) throw new NotFoundException('Feature not found');

    const feature = await this.prisma.feature.update({ where: { id }, data: dto });
    await this.audit.log(adminId, 'feature.update', id, { ...dto });
    return feature;
  }

  async remove(adminId: string, id: string) {
    const existing = await this.prisma.feature.findUnique({ where: { id } });
    if (!existing) throw new NotFoundException('Feature not found');

    await this.prisma.feature.delete({ where: { id } });
    await this.audit.log(adminId, 'feature.delete', id, { title: existing.title });
    return { id };
  }
}
