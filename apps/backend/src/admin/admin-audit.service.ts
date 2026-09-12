import { Injectable } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { ListQueryDto, paginate } from '../common/dto/list-query.dto';

@Injectable()
export class AdminAuditService {
  constructor(private readonly prisma: PrismaService) {}

  log(
    adminId: string,
    action: string,
    target?: string,
    meta?: Record<string, unknown>,
  ) {
    return this.prisma.adminAuditLog.create({
      data: { adminId, action, target, meta: meta as Prisma.InputJsonValue },
    });
  }

  /** Was previously write-only from the interface's perspective (docs C-28: no UI to read this trail, only direct DB access). */
  async findAll({ page = 1, limit = 20, search = '' }: ListQueryDto) {
    // Trimmed so a copy-pasted search with stray leading/trailing
    // whitespace still matches instead of silently returning nothing.
    const trimmedSearch = (search ?? '').trim();
    const where: Prisma.AdminAuditLogWhereInput = trimmedSearch
      ? {
          OR: [
            { action: { contains: trimmedSearch, mode: 'insensitive' } },
            { target: { contains: trimmedSearch, mode: 'insensitive' } },
          ],
        }
      : {};

    const [items, total] = await Promise.all([
      this.prisma.adminAuditLog.findMany({
        where,
        orderBy: { createdAt: 'desc' },
        skip: (page - 1) * limit,
        take: limit,
      }),
      this.prisma.adminAuditLog.count({ where }),
    ]);

    return paginate(items, total, page, limit);
  }
}
