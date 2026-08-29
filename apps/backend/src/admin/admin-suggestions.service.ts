import { Injectable, NotFoundException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { ListQueryDto, paginate } from '../common/dto/list-query.dto';
import { AdminAuditService } from './admin-audit.service';
import { ReviewSuggestionDto } from './dto/review-suggestion.dto';

@Injectable()
export class AdminSuggestionsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AdminAuditService,
  ) {}

  async findAll({ page = 1, limit = 20, search = '' }: ListQueryDto) {
    const where: Prisma.ServiceSuggestionWhereInput = search
      ? { name: { contains: search, mode: 'insensitive' } }
      : {};

    const [items, total] = await Promise.all([
      this.prisma.serviceSuggestion.findMany({
        where,
        include: { user: { select: { email: true } } },
        orderBy: { createdAt: 'desc' },
        skip: (page - 1) * limit,
        take: limit,
      }),
      this.prisma.serviceSuggestion.count({ where }),
    ]);

    return paginate(items, total, page, limit);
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
