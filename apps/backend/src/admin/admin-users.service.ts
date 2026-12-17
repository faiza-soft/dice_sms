import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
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
  showProviderCode: true,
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
    // Trimmed so a copy-pasted search with stray leading/trailing
    // whitespace still matches instead of silently returning nothing.
    const trimmedSearch = (search ?? '').trim();
    return trimmedSearch
      ? { email: { contains: trimmedSearch, mode: 'insensitive' } }
      : {};
  }

  /** Tab strip → the exact isBanned value each tab shows. */
  private statusFilter(status?: string): Prisma.UserWhereInput {
    if (status === 'active') return { isBanned: false };
    if (status === 'banned') return { isBanned: true };
    return {};
  }

  async findAll({
    page = 1,
    limit = 20,
    search = '',
    status = '',
  }: ListQueryDto) {
    // baseWhere excludes status so the tab counts below reflect the current
    // search across every status at once, not just whichever tab is active.
    const baseWhere = this.buildWhere(search);
    const where: Prisma.UserWhereInput = {
      ...baseWhere,
      ...this.statusFilter(status),
    };

    const [items, total, grouped] = await Promise.all([
      this.prisma.user.findMany({
        where,
        select: LIST_SELECT,
        orderBy: { createdAt: 'desc' },
        skip: (page - 1) * limit,
        take: limit,
      }),
      this.prisma.user.count({ where }),
      this.prisma.user.groupBy({
        by: ['isBanned'],
        where: baseWhere,
        _count: { _all: true },
      }),
    ]);

    const banned = grouped.find((g) => g.isBanned)?._count._all ?? 0;
    const active = grouped.find((g) => !g.isBanned)?._count._all ?? 0;
    const statusCounts = { all: active + banned, active, banned };

    return { ...paginate(items, total, page, limit), statusCounts };
  }

  async exportCsv({ search = '', status = '' }: ListQueryDto): Promise<string> {
    const where: Prisma.UserWhereInput = {
      ...this.buildWhere(search),
      ...this.statusFilter(status),
    };
    const EXPORT_ROW_CAP = 5_000;

    const users = await this.prisma.user.findMany({
      where,
      select: LIST_SELECT,
      orderBy: { createdAt: 'desc' },
      take: EXPORT_ROW_CAP,
    });

    return toCsv(
      [
        'id',
        'email',
        'balanceCents',
        'rentalLimit',
        'isBanned',
        'deleted',
        'createdAt',
      ],
      users.map((u) => [
        u.id,
        u.email,
        u.balanceCents,
        u.rentalLimit,
        u.isBanned,
        u.deletedAt !== null,
        u.createdAt.toISOString(),
      ]),
    );
  }

  async adjust(adminId: string, userId: string, dto: AdjustUserDto) {
    const user = await this.prisma.user.findUnique({ where: { id: userId } });
    if (!user) throw new NotFoundException('User not found');

    const updated = await this.prisma.$transaction(async (tx) => {
      // A debit (negative adjustment) is conditional on the WHERE clause —
      // unlike every other balance-debiting path in this codebase (rental
      // charges, LTR renewals), this admin adjustment previously had no
      // floor at all, so a large negative value (typo, or a compromised
      // admin session) could drive balanceCents permanently negative with
      // no DB constraint stopping it.
      const isDebit =
        !!dto.balanceAdjustmentCents && dto.balanceAdjustmentCents < 0;
      const claimed = await tx.user.updateMany({
        where: {
          id: userId,
          ...(isDebit && {
            balanceCents: { gte: -dto.balanceAdjustmentCents! },
          }),
        },
        data: {
          ...(dto.isBanned !== undefined && { isBanned: dto.isBanned }),
          ...(dto.rentalLimit !== undefined && {
            rentalLimit: dto.rentalLimit,
          }),
          ...(dto.transfersEnabled !== undefined && {
            transfersEnabled: dto.transfersEnabled,
          }),
          ...(dto.showProviderCode !== undefined && {
            showProviderCode: dto.showProviderCode,
          }),
          ...(dto.balanceAdjustmentCents && {
            balanceCents: { increment: dto.balanceAdjustmentCents },
          }),
        },
      });
      if (claimed.count === 0) {
        throw new BadRequestException(
          'This adjustment would leave the balance negative',
        );
      }

      // updateMany doesn't return the row — re-fetch for the API response.
      // Never select passwordHash/apiKeyHash here — this result is
      // returned directly in the API response (see admin-users.controller.ts).
      const result = await tx.user.findUniqueOrThrow({
        where: { id: userId },
        select: {
          id: true,
          email: true,
          balanceCents: true,
          rentalLimit: true,
          isBanned: true,
          transfersEnabled: true,
          showProviderCode: true,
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
