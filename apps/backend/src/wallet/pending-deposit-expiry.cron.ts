import { Injectable, Logger } from '@nestjs/common';
import { Cron, CronExpression } from '@nestjs/schedule';
import { PrismaService } from '../prisma/prisma.service';

const DAY_MS = 24 * 60 * 60 * 1000;
const STALE_AFTER_MS = DAY_MS;
/** Cryptomus expires its own invoices and we follow that; this only catches rows it doesn't know about. */
const CRYPTOMUS_STALE_AFTER_MS = 7 * DAY_MS;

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
    const now = Date.now();
    const result = await this.prisma.pendingDeposit.updateMany({
      where: {
        status: 'WAITING',
        OR: [
          {
            gateway: { not: 'cryptomus' },
            createdAt: { lt: new Date(now - STALE_AFTER_MS) },
          },
          {
            gateway: 'cryptomus',
            createdAt: { lt: new Date(now - CRYPTOMUS_STALE_AFTER_MS) },
          },
        ],
      },
      data: { status: 'EXPIRED' },
    });
    if (result.count > 0) {
      this.logger.log(`Expired ${result.count} stale pending deposit(s)`);
    }
  }
}
