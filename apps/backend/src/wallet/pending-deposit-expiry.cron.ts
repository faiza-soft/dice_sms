import { Injectable, Logger } from '@nestjs/common';
import { Cron, CronExpression } from '@nestjs/schedule';
import { PrismaService } from '../prisma/prisma.service';

const STALE_AFTER_MS = 24 * 60 * 60 * 1000; // 24 hours

/**
 * A deposit a user never actually pays for used to sit in WAITING forever
 * (docs C-16) — nothing else in the system expires it, and it clutters both
 * the user's own pending-deposit view and admin reporting. This is
 * cosmetic/bookkeeping only: the gateway's own IPN webhook remains the sole
 * source of truth for whether money actually arrived, so flipping a stale
 * row to EXPIRED here never touches a balance or a Transaction.
 */
@Injectable()
export class PendingDepositExpiryCron {
  private readonly logger = new Logger(PendingDepositExpiryCron.name);

  constructor(private readonly prisma: PrismaService) {}

  @Cron(CronExpression.EVERY_HOUR)
  async expireStaleDeposits(): Promise<void> {
    const cutoff = new Date(Date.now() - STALE_AFTER_MS);
    const result = await this.prisma.pendingDeposit.updateMany({
      where: { status: 'WAITING', createdAt: { lt: cutoff } },
      data: { status: 'EXPIRED' },
    });
    if (result.count > 0) {
      this.logger.log(
        `Expired ${result.count} stale pending deposit(s) older than 24h`,
      );
    }
  }
}
