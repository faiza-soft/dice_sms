import { Injectable, Logger } from '@nestjs/common';
import { Cron, CronExpression } from '@nestjs/schedule';
import { PrismaService } from '../prisma/prisma.service';
import { ProviderRouterService } from '../provider/provider-router.service';
import { applyReferralCommission } from './referral-commission';

/**
 * Long-term rentals (Rental.isLtr) are billed a day at a time rather than
 * once at creation — this is the heartbeat that, for every LTR rental past
 * its current expiresAt, either charges another day and pushes expiresAt
 * forward 24h (autoRenew is on and the balance covers it), or lets the
 * rental lapse to EXPIRED and releases the number back to the provider
 * (autoRenew is off, or the user can no longer afford it).
 *
 * Fills docs/11-maintenance/known-limitations.md's "Long-Term Rental Not
 * Implemented" gap: Service.ltrDailyPriceCents and Rental.isLtr/autoRenew
 * existed in the schema with no cron or billing logic ever reading them.
 *
 * Hourly rather than a stricter once-a-day cadence — same tradeoff as
 * PendingDepositExpiryCron: a rental can sit up to ~1h past its exact
 * 24h mark before this catches it, which is an acceptable drift for a
 * daily billing cycle and keeps this on the same simple @Cron pattern as
 * the rest of the codebase instead of needing per-rental delayed jobs.
 */
@Injectable()
export class LtrBillingCron {
  private readonly logger = new Logger(LtrBillingCron.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly providerRouter: ProviderRouterService,
  ) {}

  @Cron(CronExpression.EVERY_HOUR)
  async renewDueRentals(): Promise<void> {
    const due = await this.prisma.rental.findMany({
      where: { isLtr: true, status: 'WAITING', expiresAt: { lte: new Date() } },
      include: { service: true, providerAccount: true },
    });

    for (const rental of due) {
      if (rental.autoRenew) {
        const renewed = await this.prisma.$transaction(async (tx) => {
          // Conditional on the WHERE clause, same guard as every other
          // charge in this app — a concurrent balance change (e.g. the
          // user spending the rest of it elsewhere) can't push the
          // balance negative.
          const debited = await tx.user.updateMany({
            where: { id: rental.userId, balanceCents: { gte: rental.costCents } },
            data: { balanceCents: { decrement: rental.costCents } },
          });
          if (debited.count === 0) return false;

          const user = await tx.user.findUniqueOrThrow({ where: { id: rental.userId } });
          await tx.transaction.create({
            data: {
              userId: rental.userId,
              type: 'RENTAL_CHARGE',
              amountCents: -rental.costCents,
              balanceAfterCents: user.balanceCents,
              meta: { rentalId: rental.id, service: rental.service.name, ltr: true },
            },
          });
          await applyReferralCommission(tx, user, rental.id, rental.costCents, this.logger);
          await tx.rental.update({
            where: { id: rental.id },
            data: { expiresAt: new Date(Date.now() + 24 * 60 * 60 * 1000) },
          });
          await tx.notification.create({
            data: {
              userId: rental.userId,
              type: 'LTR_RENEWED',
              title: 'Long-term rental renewed',
              body: `${rental.service.name} was renewed for another day ($${(rental.costCents / 100).toFixed(2)}).`,
              meta: { rentalId: rental.id },
            },
          });
          return true;
        });

        if (renewed) {
          this.logger.log(`Renewed LTR rental ${rental.id} for another 24h ($${(rental.costCents / 100).toFixed(2)})`);
          continue;
        }
        this.logger.warn(`LTR rental ${rental.id} not renewed — insufficient balance, letting it lapse`);
      }

      // autoRenew is off, or the renewal above failed for insufficient
      // balance — either way this rental's paid-for time is up.
      await this.prisma.rental.update({ where: { id: rental.id }, data: { status: 'EXPIRED' } });
      await this.prisma.notification.create({
        data: {
          userId: rental.userId,
          type: 'LTR_EXPIRED',
          title: 'Long-term rental expired',
          body: `${rental.service.name} number expired and was released.`,
          meta: { rentalId: rental.id },
        },
      });
      try {
        const adapter = this.providerRouter.getByProviderName(rental.providerAccount.providerName);
        await adapter.cancel(rental.providerActivationId);
      } catch (err) {
        this.logger.warn(`Failed to release provider number for lapsed LTR rental ${rental.id}: ${err}`);
      }
    }
  }
}
