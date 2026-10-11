import { Injectable, Logger } from '@nestjs/common';
import { Cron, CronExpression } from '@nestjs/schedule';
import { Prisma } from '@prisma/client';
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
// Caps how many due rentals one tick processes — without this, a large
// backlog (e.g. after downtime) could keep a single hourly tick running
// past the next one's start. Same shape as OutboxDispatcherCron's
// BATCH_SIZE + `running` overlap guard below.
const BATCH_SIZE = 200;

@Injectable()
export class LtrBillingCron {
  private readonly logger = new Logger(LtrBillingCron.name);
  private running = false;

  constructor(
    private readonly prisma: PrismaService,
    private readonly providerRouter: ProviderRouterService,
  ) {}

  @Cron(CronExpression.EVERY_HOUR)
  async renewDueRentals(): Promise<void> {
    if (this.running) return;
    this.running = true;
    try {
      const due = await this.prisma.rental.findMany({
        where: {
          isLtr: true,
          status: 'WAITING',
          expiresAt: { lte: new Date() },
        },
        include: { service: true, providerAccount: true },
        take: BATCH_SIZE,
      });

      for (const rental of due) {
        try {
          await this.processRental(rental);
        } catch (err) {
          // One rental's failure must not stop the rest of this batch from
          // being billed — previously an uncaught error here (e.g. from
          // applyReferralCommission) would throw out of this for loop
          // entirely, silently skipping every other due rental for the whole
          // hour. expiresAt is still in the past, so it's picked up again on
          // the next tick regardless.
          this.logger.error(
            `LTR billing failed for rental ${rental.id}, will retry next hour: ${err instanceof Error ? err.message : String(err)}`,
          );
        }
      }
    } finally {
      this.running = false;
    }
  }

  private async processRental(
    rental: Prisma.RentalGetPayload<{
      include: { service: true; providerAccount: true };
    }>,
  ): Promise<void> {
    const outcome = await this.prisma.$transaction(async (tx) => {
      // Claim this rental's billing cycle first, keyed on the exact
      // expiresAt read in `due` above. With multiple backend replicas
      // (or two overlapping cron ticks) both fetching the same due
      // rental, this update only succeeds for whichever one runs
      // first — the other sees zero rows matched and backs off instead
      // of charging the same cycle twice. The balance check below is a
      // separate guard, against overdraft rather than duplication.
      const claimed = await tx.rental.updateMany({
        where: { id: rental.id, expiresAt: rental.expiresAt },
        data: { expiresAt: new Date(Date.now() + 24 * 60 * 60 * 1000) },
      });
      if (claimed.count === 0) return 'already_claimed' as const;

      // Re-read fresh rather than trusting the `rental.autoRenew` snapshot
      // renewDueRentals() fetched at the top of this hour's batch — a user
      // can toggle auto-renew (RentalsService.setAutoRenew) at any moment
      // between that fetch and this transaction actually running, and
      // billing off a stale "on" would charge a day the user just opted
      // out of.
      const fresh = await tx.rental.findUniqueOrThrow({
        where: { id: rental.id },
      });
      if (!fresh.autoRenew) {
        // Undo the claim — this rental should lapse below, same as the
        // insufficient-balance case.
        await tx.rental.update({
          where: { id: rental.id },
          data: { expiresAt: rental.expiresAt },
        });
        return 'autorenew_disabled' as const;
      }

      const debited = await tx.user.updateMany({
        where: {
          id: rental.userId,
          balanceCents: { gte: rental.costCents },
        },
        data: { balanceCents: { decrement: rental.costCents } },
      });
      if (debited.count === 0) {
        // Insufficient balance — undo the claim so this rental lapses
        // below instead of sitting renewed with no matching charge.
        await tx.rental.update({
          where: { id: rental.id },
          data: { expiresAt: rental.expiresAt },
        });
        return 'insufficient_balance' as const;
      }

      const user = await tx.user.findUniqueOrThrow({
        where: { id: rental.userId },
      });
      await tx.transaction.create({
        data: {
          userId: rental.userId,
          type: 'RENTAL_CHARGE',
          amountCents: -rental.costCents,
          balanceAfterCents: user.balanceCents,
          rentalId: rental.id,
          meta: {
            rentalId: rental.id,
            service: rental.service.name,
            ltr: true,
          },
        },
      });
      try {
        await applyReferralCommission(
          tx,
          user,
          rental.id,
          rental.costCents,
          this.logger,
        );
      } catch (err) {
        // Must not roll back the renewal that already stands — same
        // guarantee as rentals.service.ts's resend() and
        // rental-polling.processor.ts's own referral-commission try/catch.
        // Previously unguarded here: a throw would roll back this whole
        // transaction, including the expiresAt claim above, so the same
        // rental would be picked up again next hour, fail identically, and
        // repeat forever — never billed again, never expired.
        this.logger.error(
          `Referral commission crediting failed for LTR renewal on rental ${rental.id} — the renewal still stands: ${err instanceof Error ? err.message : String(err)}`,
        );
      }
      await tx.notification.create({
        data: {
          userId: rental.userId,
          type: 'LTR_RENEWED',
          title: 'Long-term rental renewed',
          body: `${rental.service.name} was renewed for another day ($${(rental.costCents / 100).toFixed(2)}).`,
          meta: { rentalId: rental.id },
        },
      });
      return 'renewed' as const;
    });

    if (outcome === 'renewed') {
      this.logger.log(
        `Renewed LTR rental ${rental.id} for another 24h ($${(rental.costCents / 100).toFixed(2)})`,
      );
      return;
    }
    if (outcome === 'already_claimed') {
      return; // another replica/tick already renewed or is handling this rental's current cycle
    }
    if (outcome === 'autorenew_disabled') {
      this.logger.log(
        `LTR rental ${rental.id} not renewed — auto-renew is off, letting it lapse`,
      );
    } else {
      this.logger.warn(
        `LTR rental ${rental.id} not renewed — insufficient balance, letting it lapse`,
      );
    }

    // autoRenew is off (from the start, or turned off mid-cycle), or the
    // renewal above failed for insufficient balance — either way this
    // rental's paid-for time is up. Claimed on status: 'WAITING' AND the
    // original (reverted) expiresAt — not status alone — which closes two
    // separate races: a user cancelling via rentals.service.ts's cancel()
    // in between the transaction above committing and this write running
    // (status guard), and a concurrent tick/replica successfully renewing
    // this same rental in that same window (expiresAt guard) — the
    // transaction above reverts expiresAt back to this exact value on
    // insufficient-balance/autorenew-disabled, so a status-only guard still
    // matched after a concurrent renewal pushed it forward, silently
    // stomping that just-charged renewal back to EXPIRED.
    const expired = await this.prisma.rental.updateMany({
      where: { id: rental.id, status: 'WAITING', expiresAt: rental.expiresAt },
      data: { status: 'EXPIRED' },
    });
    if (expired.count === 0) {
      // Lost the race to a concurrent renewal (or a cancel) — the
      // notification and provider release below both assume this rental
      // actually just lapsed, which it didn't: sending them anyway would
      // tell the user their just-renewed/just-cancelled number "expired and
      // was released", and actually release it at the provider out from
      // under whichever write actually won.
      return;
    }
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
      const adapter = this.providerRouter.getByProviderName(
        rental.providerAccount.providerName,
      );
      await adapter.cancel(
        rental.providerAccountId,
        rental.providerActivationId,
      );
    } catch (err) {
      this.logger.warn(
        `Failed to release provider number for lapsed LTR rental ${rental.id}: ${err instanceof Error ? err.message : String(err)}`,
      );
    }
  }
}
