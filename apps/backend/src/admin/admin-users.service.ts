import { Injectable, NotFoundException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { toCsv } from '../common/csv';
import { AdjustUserDto } from './dto/adjust-user.dto';
import { AdminAuditService } from './admin-audit.service';
import { ListQueryDto, paginate } from '../common/dto/list-query.dto';

const LIST_SELECT = {
  id: true,
  email: true,
  balanceCents: true,
  rentalLimit: true,
  isBanned: true,
  deletedAt: true,
  createdAt: true,
} as const;

@Injectable()
export class AdminUsersService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AdminAuditService,
  ) {}

  private buildWhere(search?: string): Prisma.UserWhereInput {
    return search ? { email: { contains: search, mode: 'insensitive' } } : {};
  }

  async findAll({ page = 1, limit = 10, search = '' }: ListQueryDto) {
    const where = this.buildWhere(search);

    const [items, total] = await Promise.all([
      this.prisma.user.findMany({
        where,
        select: LIST_SELECT,
        orderBy: { createdAt: 'desc' },
        skip: (page - 1) * limit,
        take: limit,
      }),
      this.prisma.user.count({ where }),
    ]);

    return paginate(items, total, page, limit);
  }

  async exportCsv({ search = '' }: ListQueryDto): Promise<string> {
    const where = this.buildWhere(search);
    const EXPORT_ROW_CAP = 5_000;

    const users = await this.prisma.user.findMany({
      where,
      select: LIST_SELECT,
      orderBy: { createdAt: 'desc' },
      take: EXPORT_ROW_CAP,
    });

    return toCsv(
      ['id', 'email', 'balanceCents', 'rentalLimit', 'isBanned', 'deleted', 'createdAt'],
      users.map((u) => [u.id, u.email, u.balanceCents, u.rentalLimit, u.isBanned, u.deletedAt !== null, u.createdAt.toISOString()]),
    );
  }

  async adjust(adminId: string, userId: string, dto: AdjustUserDto) {
    const user = await this.prisma.user.findUnique({ where: { id: userId } });
    if (!user) throw new NotFoundException('User not found');

    const updated = await this.prisma.$transaction(async (tx) => {
      const result = await tx.user.update({
        where: { id: userId },
        data: {
          ...(dto.isBanned !== undefined && { isBanned: dto.isBanned }),
          ...(dto.rentalLimit !== undefined && { rentalLimit: dto.rentalLimit }),
          ...(dto.balanceAdjustmentCents && { balanceCents: { increment: dto.balanceAdjustmentCents } }),
        },
        // Never select passwordHash/apiKeyHash here — this result is
        // returned directly in the API response (see admin-users.controller.ts).
        select: {
          id: true,
          email: true,
          balanceCents: true,
          rentalLimit: true,
          isBanned: true,
          createdAt: true,
        },
      });

      if (dto.balanceAdjustmentCents) {
        await tx.transaction.create({
          data: {
            userId,
            type: 'ADMIN_ADJUSTMENT',
            amountCents: dto.balanceAdjustmentCents,
            balanceAfterCents: result.balanceCents,
            meta: { adminId },
          },
        });
      }

      return result;
    });

    await this.audit.log(adminId, 'user.adjust', userId, { ...dto });
    return updated;
  }
}
