import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { toCsv } from '../common/csv';
import { AdminAuditService } from './admin-audit.service';
import { ListQueryDto, paginate } from '../common/dto/list-query.dto';

@Injectable()
export class AdminPaymentsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AdminAuditService,
  ) {}

  private buildWhere(search?: string): Prisma.TransactionWhereInput {
    return search ? { user: { email: { contains: search, mode: 'insensitive' } } } : {};
  }

  async findAll({ page = 1, limit = 10, search = '' }: ListQueryDto) {
    const where = this.buildWhere(search);

    const [items, total] = await Promise.all([
      this.prisma.transaction.findMany({
        where,
        include: { user: { select: { email: true } } },
        orderBy: { createdAt: 'desc' },
        skip: (page - 1) * limit,
        take: limit,
      }),
      this.prisma.transaction.count({ where }),
    ]);

    return paginate(items, total, page, limit);
  }

  /** Same filter as findAll, but the full matching set (capped) rather than one page — exports are a deliberate one-off pull, not a paginated view. */
  async exportCsv({ search = '' }: ListQueryDto): Promise<string> {
    const where = this.buildWhere(search);
    const EXPORT_ROW_CAP = 5_000;

    const transactions = await this.prisma.transaction.findMany({
      where,
      include: { user: { select: { email: true } } },
      orderBy: { createdAt: 'desc' },
      take: EXPORT_ROW_CAP,
    });

    return toCsv(
      ['id', 'userEmail', 'type', 'amountCents', 'balanceAfterCents', 'createdAt'],
      transactions.map((tx) => [tx.id, tx.user.email, tx.type, tx.amountCents, tx.balanceAfterCents, tx.createdAt.toISOString()]),
    );
  }

  /**
   * Manual, admin-triggered reversal of a rental's RENTAL_CHARGE — the only
   * refund path that currently exists (see docs C-03: RENTAL_REFUND was a
   * defined transaction type with no code path that ever created one).
   * There is no automatic refund trigger; "no code, no charge" already
   * covers the case where a rental never gets charged in the first place.
   */
  async refundRental(adminId: string, rentalId: string) {
    const rental = await this.prisma.rental.findUnique({ where: { id: rentalId } });
    if (!rental) throw new NotFoundException('Rental not found');
    if (rental.refundedAt) throw new BadRequestException('This rental has already been refunded');
    if (rental.status !== 'RECEIVED') {
      throw new BadRequestException('Only a rental that was actually charged (status RECEIVED) can be refunded');
    }

    const charge = await this.prisma.transaction.findFirst({
      where: { type: 'RENTAL_CHARGE', meta: { path: ['rentalId'], equals: rentalId } },
    });
    if (!charge) {
      throw new BadRequestException('No charge was ever recorded for this rental — nothing to refund');
    }

    const refundCents = Math.abs(charge.amountCents);

    const result = await this.prisma.$transaction(async (tx) => {
      const user = await tx.user.update({
        where: { id: rental.userId },
        data: { balanceCents: { increment: refundCents } },
      });
      const refund = await tx.transaction.create({
        data: {
          userId: rental.userId,
          type: 'RENTAL_REFUND',
          amountCents: refundCents,
          balanceAfterCents: user.balanceCents,
          meta: { rentalId: rental.id, originalTransactionId: charge.id },
        },
      });
      await tx.rental.update({ where: { id: rental.id }, data: { refundedAt: new Date() } });
      return refund;
    });

    await this.audit.log(adminId, 'payments.refundRental', rentalId, { refundCents });
    return result;
  }
}
