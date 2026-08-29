import { ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { CreateServiceDto } from './dto/create-service.dto';
import { ListQueryDto, paginate } from '../common/dto/list-query.dto';
import { UpdateServiceDto } from './dto/update-service.dto';
import { AdminAuditService } from './admin-audit.service';

@Injectable()
export class AdminServicesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AdminAuditService,
  ) {}

  async findAll({ page = 1, limit = 10, search = '' }: ListQueryDto) {
    const where: Prisma.ServiceWhereInput = search
      ? {
          OR: [
            { name: { contains: search, mode: 'insensitive' } },
            { code: { contains: search, mode: 'insensitive' } },
          ],
        }
      : {};

    const [items, total] = await Promise.all([
      this.prisma.service.findMany({
        where,
        include: {
          providerMappings: {
            include: {
              // Never select apiKeyEncrypted here — see admin-providers.service.ts,
              // which was fixed for the same leak (commit db2baa5); this include
              // was the instance that got missed.
              providerAccount: {
                select: {
                  id: true,
                  providerName: true,
                  liveBalanceCents: true,
                  priority: true,
                  isActive: true,
                  healthStatus: true,
                  createdAt: true,
                },
              },
            },
          },
        },
        orderBy: { name: 'asc' },
        skip: (page - 1) * limit,
        take: limit,
      }),
      this.prisma.service.count({ where }),
    ]);

    return paginate(items, total, page, limit);
  }

  /** Maps the new service onto whichever provider is currently active — see ProviderRouterService. */
  async create(adminId: string, dto: CreateServiceDto) {
    const existing = await this.prisma.service.findUnique({ where: { code: dto.code } });
    if (existing) throw new ConflictException('A service with this code already exists');

    const activeProvider = await this.prisma.providerAccount.findFirst({
      where: { isActive: true },
      orderBy: { priority: 'asc' },
    });
    if (!activeProvider) throw new NotFoundException('No active provider account configured');

    const service = await this.prisma.service.create({
      data: {
        name: dto.name,
        code: dto.code,
        basePriceCents: dto.basePriceCents,
        rentMinutes: dto.rentMinutes ?? 7,
        multipleSms: dto.multipleSms ?? false,
        providerMappings: {
          create: {
            providerAccountId: activeProvider.id,
            providerServiceCode: dto.providerServiceCode,
            providerCostCents: dto.providerCostCents,
          },
        },
      },
    });

    await this.audit.log(adminId, 'service.create', service.id, { code: service.code });
    return service;
  }

  async update(adminId: string, serviceId: string, dto: UpdateServiceDto) {
    const service = await this.prisma.service.update({ where: { id: serviceId }, data: dto });
    await this.audit.log(adminId, 'service.update', serviceId, { ...dto });
    return service;
  }
}
