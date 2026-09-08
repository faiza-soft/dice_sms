import { Injectable, NotFoundException } from '@nestjs/common';
import { Prisma, SuggestionStatus } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { ListQueryDto, paginate } from '../common/dto/list-query.dto';
import { AdminAuditService } from './admin-audit.service';
import { ReviewSuggestionDto } from './dto/review-suggestion.dto';

const ALL_STATUSES = ['PENDING', 'APPROVED', 'REJECTED'] as const;

@Injectable()
export class AdminSuggestionsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AdminAuditService,
  ) {}

  async findAll({ page = 1, limit = 20, search = '', status = '' }: ListQueryDto) {
    // Trimmed so a copy-pasted search with stray leading/trailing
    // whitespace still matches instead of silently returning nothing.
    const trimmedSearch = (search ?? '').trim();
    const baseWhere: Prisma.ServiceSuggestionWhereInput = trimmedSearch
      ? { name: { contains: trimmedSearch, mode: 'insensitive' } }
      : {};
    const statusValue = (ALL_STATUSES as readonly string[]).includes(status.toUpperCase())
      ? (status.toUpperCase() as SuggestionStatus)
      : undefined;
    const where: Prisma.ServiceSuggestionWhereInput = { ...baseWhere, ...(statusValue ? { status: statusValue } : {}) };

    const [items, total, grouped] = await Promise.all([
      this.prisma.serviceSuggestion.findMany({
        where,
        include: { user: { select: { email: true } } },
        orderBy: { createdAt: 'desc' },
        skip: (page - 1) * limit,
        take: limit,
      }),
      this.prisma.serviceSuggestion.count({ where }),
      this.prisma.serviceSuggestion.groupBy({ by: ['status'], where: baseWhere, _count: { _all: true } }),
    ]);

    const countByStatus = Object.fromEntries(grouped.map((g) => [g.status, g._count._all])) as Partial<
      Record<SuggestionStatus, number>
    >;
    const statusCounts = {
      all: grouped.reduce((sum, g) => sum + g._count._all, 0),
      pending: countByStatus.PENDING ?? 0,
      approved: countByStatus.APPROVED ?? 0,
      rejected: countByStatus.REJECTED ?? 0,
    };

    return { ...paginate(items, total, page, limit), statusCounts };
  }

  /**
   * Purely a triage decision, not automation — approving a suggestion does
   * not create a Service row on its own. An admin still adds the actual
   * service through the normal Services page once they've decided to.
   */
  async review(adminId: string, id: string, dto: ReviewSuggestionDto) {
    const suggestion = await this.prisma.serviceSuggestion.findUnique({ where: { id } });
    if (!suggestion) throw new NotFoundException('Suggestion not found');

    const updated = await this.prisma.serviceSuggestion.update({
      where: { id },
      data: { status: dto.status, reviewedAt: new Date() },
    });
    await this.audit.log(adminId, 'suggestion.review', id, { status: dto.status });
    return updated;
  }
}
