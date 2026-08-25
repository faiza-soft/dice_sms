import { Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { AdjustUserDto } from './dto/adjust-user.dto';
import { AdminAuditService } from './admin-audit.service';

@Injectable()
export class AdminUsersService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AdminAuditService,
  ) {}

  findAll() {
    return this.prisma.user.findMany({
      select: {
        id: true,
        email: true,
        balanceCents: true,
        rentalLimit: true,
        isBanned: true,
        createdAt: true,
      },
      orderBy: { createdAt: 'desc' },
      take: 200,
    });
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
