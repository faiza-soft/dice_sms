import { Injectable, NotFoundException } from '@nestjs/common';
import { FraudFlagStatus, Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { ListQueryDto, paginate } from '../common/dto/list-query.dto';
import { AdminAuditService } from './admin-audit.service';
import { ReviewFraudFlagDto } from './dto/review-fraud-flag.dto';

const ALL_STATUSES = ['OPEN', 'DISMISSED'] as const;

@Injectable()
export class AdminFraudService {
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
    const baseWhere: Prisma.FraudFlagWhereInput = trimmedSearch
      ? { user: { email: { contains: trimmedSearch, mode: 'insensitive' } } }
      : {};
    const statusValue = (ALL_STATUSES as readonly string[]).includes(
      status.toUpperCase(),
    )
      ? (status.toUpperCase() as FraudFlagStatus)
      : undefined;
    const where: Prisma.FraudFlagWhereInput = {
      ...baseWhere,
      ...(statusValue ? { status: statusValue } : {}),
    };

    const [items, total, grouped] = await Promise.all([
      this.prisma.fraudFlag.findMany({
        where,
        include: { user: { select: { email: true, isBanned: true } } },
        orderBy: { createdAt: 'desc' },
        skip: (page - 1) * limit,
        take: limit,
      }),
      this.prisma.fraudFlag.count({ where }),
      this.prisma.fraudFlag.groupBy({
        by: ['status'],
        where: baseWhere,
        _count: { _all: true },
      }),
    ]);

    const countByStatus = Object.fromEntries(
      grouped.map((g) => [g.status, g._count._all]),
    ) as Partial<Record<FraudFlagStatus, number>>;
    const statusCounts = {
      all: grouped.reduce((sum, g) => sum + g._count._all, 0),
      open: countByStatus.OPEN ?? 0,
      dismissed: countByStatus.DISMISSED ?? 0,
    };

    return { ...paginate(items, total, page, limit), statusCounts };
  }

  /** Review is purely a triage decision — dismissing a flag never touches the flagged user; banning (if warranted) still happens through the normal Users page. */
  async review(adminId: string, id: string, dto: ReviewFraudFlagDto) {
    const flag = await this.prisma.fraudFlag.findUnique({ where: { id } });
    if (!flag) throw new NotFoundException('Fraud flag not found');

    const updated = await this.prisma.fraudFlag.update({
      where: { id },
      data: { status: dto.status, reviewedAt: new Date() },
    });
    await this.audit.log(adminId, 'fraud-flag.review', id, {
      status: dto.status,
    });
    return updated;
  }
}
