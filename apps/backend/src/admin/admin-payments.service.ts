import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Prisma, TransactionType } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { toCsv } from '../common/csv';
import { AdminAuditService } from './admin-audit.service';
import { ListQueryDto, paginate } from '../common/dto/list-query.dto';

/** Payments tab strip → the exact transaction type(s) each tab shows. "Transfers" combines both directions into one tab. */
const TAB_TYPE_MAP: Record<string, TransactionType[]> = {
  deposits: [TransactionType.DEPOSIT],
  rentalCharges: [TransactionType.RENTAL_CHARGE],
  refunds: [TransactionType.RENTAL_REFUND],
  referralCommissions: [TransactionType.REFERRAL_COMMISSION],
  transfers: [TransactionType.TRANSFER_IN, TransactionType.TRANSFER_OUT],
  adjustments: [TransactionType.ADMIN_ADJUSTMENT],
};

@Injectable()
export class AdminPaymentsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AdminAuditService,
  ) {}

  private buildWhere(search?: string): Prisma.TransactionWhereInput {
    // Trimmed so a copy-pasted search with stray leading/trailing
    // whitespace still matches instead of silently returning nothing.
    const trimmedSearch = (search ?? '').trim();
    return trimmedSearch
      ? { user: { email: { contains: trimmedSearch, mode: 'insensitive' } } }
      : {};
  }

  async findAll({
    page = 1,
    limit = 20,
    search = '',
    status = '',
  }: ListQueryDto) {
    const baseWhere = this.buildWhere(search);
    const types = TAB_TYPE_MAP[status];
    const where: Prisma.TransactionWhereInput = {
      ...baseWhere,
      ...(types ? { type: { in: types } } : {}),
    };

    const [items, total, grouped] = await Promise.all([
      this.prisma.transaction.findMany({
        where,
        include: { user: { select: { email: true } } },
        orderBy: { createdAt: 'desc' },
        skip: (page - 1) * limit,
        take: limit,
      }),
      this.prisma.transaction.count({ where }),
      this.prisma.transaction.groupBy({
        by: ['type'],
        where: baseWhere,
        _count: { _all: true },
      }),
    ]);

    const countByType = Object.fromEntries(
      grouped.map((g) => [g.type, g._count._all]),
    ) as Partial<Record<TransactionType, number>>;
    const countOf = (types: TransactionType[]) =>
      types.reduce((sum, t) => sum + (countByType[t] ?? 0), 0);
    const statusCounts = {
      all: grouped.reduce((sum, g) => sum + g._count._all, 0),
      deposits: countOf(TAB_TYPE_MAP.deposits),
      rentalCharges: countOf(TAB_TYPE_MAP.rentalCharges),
      refunds: countOf(TAB_TYPE_MAP.refunds),
      referralCommissions: countOf(TAB_TYPE_MAP.referralCommissions),
      transfers: countOf(TAB_TYPE_MAP.transfers),
      adjustments: countOf(TAB_TYPE_MAP.adjustments),
    };

    return { ...paginate(items, total, page, limit), statusCounts };
  }

  /** Same filter as findAll, but the full matching set (capped) rather than one page — exports are a deliberate one-off pull, not a paginated view. */
  async exportCsv({ search = '', status = '' }: ListQueryDto): Promise<string> {
    const types = TAB_TYPE_MAP[status];
    const where: Prisma.TransactionWhereInput = {
      ...this.buildWhere(search),
      ...(types ? { type: { in: types } } : {}),
    };
    const EXPORT_ROW_CAP = 5_000;

    const transactions = await this.prisma.transaction.findMany({
      where,
      include: { user: { select: { email: true } } },
      orderBy: { createdAt: 'desc' },
      take: EXPORT_ROW_CAP,
    });

    return toCsv(
      [
        'id',
        'userEmail',
        'type',
        'amountCents',
        'balanceAfterCents',
        'createdAt',
      ],
      transactions.map((tx) => [
        tx.id,
        tx.user.email,
        tx.type,
        tx.amountCents,
        tx.balanceAfterCents,
        tx.createdAt.toISOString(),
      ]),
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
    const rental = await this.prisma.rental.findUnique({
      where: { id: rentalId },
    });
    if (!rental) throw new NotFoundException('Rental not found');
    if (rental.refundedAt)
      throw new BadRequestException('This rental has already been refunded');
    // ADR-007: LTR rentals never reach RECEIVED (rental-polling.processor.ts
    // deliberately never claims it for them — they stay WAITING for life,
    // billed daily by LtrBillingCron instead), which made every LTR charge
    // structurally unrefundable through this, the only refund tool in the
    // app. A short-term WAITING rental (never charged — "no code, no
    // charge") is still correctly rejected below by the "nothing to
    // refund" check once no RENTAL_CHARGE rows are found for it.
    const refundable =
      rental.status === 'RECEIVED' ||
      (rental.isLtr && rental.status === 'WAITING');
    if (!refundable) {
      throw new BadRequestException(
        'Only a rental that was actually charged (status RECEIVED, or an active long-term rental) can be refunded',
      );
    }

    const result = await this.prisma.$transaction(async (tx) => {
      // Conditional on the WHERE clause, not a separate read-then-write —
      // the refundable check above ran outside this transaction, so two
      // concurrent refund calls (a double-click, or two admins) could both
      // pass it before either transaction commits. Claiming refundedAt here
      // first closes that race the same way wallet.service.ts's transfer/
      // deposit-credit guards already do for balance changes.
      const claimed = await tx.rental.updateMany({
        where: { id: rental.id, refundedAt: null },
        data: { refundedAt: new Date() },
      });
      if (claimed.count === 0) {
        throw new BadRequestException('This rental has already been refunded');
      }

      // ADR-007/ADR-008: sums every RENTAL_CHARGE this rental ever accrued,
      // not just one — a rental can have several (rentals.service.ts's
      // resend() stacks another on top of the original, and an LTR rental
      // accrues one per billed day). Read AFTER the refundedAt claim above
      // (inside the same transaction, using `tx`) rather than before it —
      // reading first left a window where a charge landing between the read
      // and the claim would be silently excluded from this refund and then
      // permanently unrefundable, since refundedAt is a single per-rental
      // gate. This doesn't fully close that window (a concurrent resend()
      // charge whose own transaction is still in flight when this one
      // commits is still missed — same structural limit as the gate
      // itself), but it does remove the easy, fully-sequential case of it.
      const charges = await tx.transaction.findMany({
        where: { type: 'RENTAL_CHARGE', rentalId },
      });
      if (charges.length === 0) {
        throw new BadRequestException(
          'No charge was ever recorded for this rental — nothing to refund',
        );
      }
      const refundCents = charges.reduce(
        (sum, c) => sum + Math.abs(c.amountCents),
        0,
      );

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
          rentalId: rental.id,
          meta: {
            rentalId: rental.id,
            originalTransactionIds: charges.map((c) => c.id),
          },
        },
      });
      // Durable audit (ADR-005): written as an outbox event in this SAME
      // transaction as the refund itself, instead of a direct
      // AdminAuditLog insert after commit — a transient failure writing
      // the audit trail can no longer turn an already-completed refund
      // into an apparent 500 to the admin (the bug this replaced: the
      // refund transaction above was always correct/idempotent thanks to
      // the refundedAt claim, but a failed post-commit `audit.log()` call
      // still surfaced as a request failure, tempting a confusing retry).
      // OutboxDispatcherCron creates the real AdminAuditLog row afterward.
      await this.audit.logDurable(
        tx,
        adminId,
        'payments.refundRental',
        rentalId,
        {
          refundCents,
        },
      );
      return refund;
    });

    return result;
  }
}
