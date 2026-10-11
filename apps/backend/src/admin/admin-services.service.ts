import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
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

  async findAll({
    page = 1,
    limit = 20,
    search = '',
    status = '',
  }: ListQueryDto) {
    // Trimmed so a copy-pasted search with stray leading/trailing
    // whitespace still matches instead of silently returning nothing.
    const trimmedSearch = (search ?? '').trim();
    // baseWhere excludes isActive so the tab counts below reflect the
    // current search across both states at once, not just the active tab.
    const baseWhere: Prisma.ServiceWhereInput = trimmedSearch
      ? {
          OR: [
            { name: { contains: trimmedSearch, mode: 'insensitive' } },
            { code: { contains: trimmedSearch, mode: 'insensitive' } },
          ],
        }
      : {};
    const where: Prisma.ServiceWhereInput = {
      ...baseWhere,
      ...(status === 'active'
        ? { isActive: true }
        : status === 'disabled'
          ? { isActive: false }
          : {}),
    };

    const [items, total, grouped] = await Promise.all([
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
                  label: true,
                  liveBalanceCents: true,
                  isActive: true,
                  healthStatus: true,
                  createdAt: true,
                },
              },
            },
          },
        },
        // The Sep-21 bulk import inserted ~985 services in one transaction,
        // all sharing the exact same createdAt millisecond — with no
        // tiebreaker, Postgres falls back to physical row order for those
        // ties, and an UPDATE (e.g. toggling isActive) rewrites a new row
        // version that lands at the end of storage, making the just-toggled
        // service visibly jump to the last page. `name` breaks the tie
        // deterministically so the list order stays stable across edits.
        orderBy: [{ createdAt: 'desc' }, { name: 'asc' }],
        skip: (page - 1) * limit,
        take: limit,
      }),
      this.prisma.service.count({ where }),
      this.prisma.service.groupBy({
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

  /**
   * Maps the new service onto whichever ProviderAccount the admin actually
   * browsed/picked in the "Add Service" catalog picker (dto.providerAccountId)
   * — previously this always mapped to "whichever provider is currently
   * active" regardless of which provider's catalog the admin looked at,
   * which silently mismapped a service to the wrong provider whenever more
   * than one ProviderAccount existed. Falls back to the most-recently-added
   * active provider only when no specific one was picked (the manual-entry
   * path, which never browsed a catalog to pick from in the first place).
   */
  async create(adminId: string, dto: CreateServiceDto) {
    const existing = await this.prisma.service.findUnique({
      where: { code: dto.code },
    });
    if (existing)
      throw new ConflictException('A service with this code already exists');

    const provider = dto.providerAccountId
      ? await this.prisma.providerAccount.findUnique({
          where: { id: dto.providerAccountId },
        })
      : await this.prisma.providerAccount.findFirst({
          where: { isActive: true },
          orderBy: { createdAt: 'desc' },
        });
    if (!provider) {
      throw new NotFoundException(
        dto.providerAccountId
          ? 'Selected provider not found'
          : 'No active provider account configured',
      );
    }

    const service = await this.prisma.service.create({
      data: {
        name: dto.name,
        code: dto.code,
        displayOrder: dto.displayOrder ?? null,
        basePriceCents: dto.basePriceCents,
        ltrDailyPriceCents: dto.ltrDailyPriceCents,
        rentMinutes: dto.rentMinutes ?? 20,
        multipleSms: dto.multipleSms ?? false,
        providerMappings: {
          create: {
            providerAccountId: provider.id,
            providerServiceCode: dto.providerServiceCode,
            providerCostCents: dto.providerCostCents,
          },
        },
      },
    });

    await this.audit.log(adminId, 'service.create', service.id, {
      code: service.code,
    });
    return service;
  }

  async update(adminId: string, serviceId: string, dto: UpdateServiceDto) {
    if (dto.code) {
      const existing = await this.prisma.service.findUnique({
        where: { code: dto.code },
      });
      if (existing && existing.id !== serviceId)
        throw new ConflictException('A service with this code already exists');
    }
    const service = await this.prisma.service.update({
      where: { id: serviceId },
      data: dto,
    });
    await this.audit.log(adminId, 'service.update', serviceId, { ...dto });
    return service;
  }

  /**
   * A service with any rental history can't be hard-deleted — Rental.serviceId
   * is a required FK with no cascade, by design (deleting a service should
   * never silently destroy real transaction/rental history). The
   * Active/Disabled toggle is the actual "remove from sale" mechanism for a
   * service that's ever been rented; this delete only ever succeeds for a
   * service nobody has used yet (e.g. one just added by mistake).
   */
  async delete(adminId: string, serviceId: string) {
    const service = await this.prisma.service.findUnique({
      where: { id: serviceId },
    });
    if (!service) throw new NotFoundException('Service not found');

    const rentalCount = await this.prisma.rental.count({
      where: { serviceId },
    });
    if (rentalCount > 0) {
      throw new BadRequestException(
        `Can't delete — ${rentalCount} rental${rentalCount === 1 ? '' : 's'} reference this service. Disable it instead to stop new rentals.`,
      );
    }

    await this.prisma.$transaction([
      this.prisma.providerServiceMap.deleteMany({ where: { serviceId } }),
      this.prisma.service.delete({ where: { id: serviceId } }),
    ]);
    await this.audit.log(adminId, 'service.delete', serviceId, {
      code: service.code,
      name: service.name,
    });
  }
}
