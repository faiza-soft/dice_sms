import { InjectQueue, Processor, WorkerHost } from '@nestjs/bullmq';
import { Logger } from '@nestjs/common';
import { Job, Queue } from 'bullmq';
import { PrismaService } from '../../prisma/prisma.service';
import { ProviderRouterService } from '../../provider/provider-router.service';
import { EventsService } from '../../events/events.service';
import { RENTAL_POLLING_QUEUE } from '../../queue/queue.module';

const POLL_INTERVAL_MS = 3_000;

interface PollJobData {
  rentalId: string;
}

/**
 * Background half of the rental lifecycle: polls the active provider every
 * ~3 seconds per rental (matching DaisySMS's documented polling cadence,
 * see docs/REQUIREMENTS.md §2) until a code arrives, the rental expires, or
 * it's cancelled out from under this job. The client-facing GET endpoint
 * never talks to the provider directly — it only ever reads what this
 * worker has already written to Postgres.
 */
@Processor(RENTAL_POLLING_QUEUE)
export class RentalPollingProcessor extends WorkerHost {
  private readonly logger = new Logger(RentalPollingProcessor.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly providerRouter: ProviderRouterService,
    private readonly events: EventsService,
    @InjectQueue(RENTAL_POLLING_QUEUE) private readonly pollingQueue: Queue,
  ) {
    super();
  }

  async process(job: Job<PollJobData>): Promise<void> {
    const rental = await this.prisma.rental.findUnique({
      where: { id: job.data.rentalId },
      include: { service: true },
    });

    if (!rental || rental.status !== 'WAITING') {
      return; // cancelled, already resolved, or deleted — stop polling
    }

    if (rental.expiresAt.getTime() <= Date.now()) {
      await this.prisma.rental.update({ where: { id: rental.id }, data: { status: 'EXPIRED' } });
      return;
    }

    const adapter = this.providerRouter.getPrimary();
    const result = await adapter.getStatus(rental.providerActivationId);

    if (result.status === 'received' && result.code) {
      await this.prisma.$transaction(async (tx) => {
        // The code has genuinely arrived — it's shown to the user regardless
        // of what happens with billing below. "No code, no charge" is a
        // promise about charging, not about withholding a code that exists.
        await tx.smsCode.create({
          data: { rentalId: rental.id, code: result.code!, fullText: result.fullText },
        });
        await tx.rental.update({ where: { id: rental.id }, data: { status: 'RECEIVED' } });

        // Conditional on the WHERE clause so a concurrent charge (another
        // rental resolving for this user at the same instant) can't push
        // the balance negative. On the rare loss of that race, the code
        // still stands — the charge is simply skipped rather than the
        // rental being left in an inconsistent state.
        const debited = await tx.user.updateMany({
          where: { id: rental.userId, balanceCents: { gte: rental.costCents } },
          data: { balanceCents: { decrement: rental.costCents } },
        });

        if (debited.count === 0) {
          this.logger.warn(
            `Skipped RENTAL_CHARGE for rental ${rental.id} (user ${rental.userId}) — ` +
              'balance was insufficient at charge time, likely a concurrent-rental race. Code was still delivered.',
          );
          return;
        }

        const user = await tx.user.findUniqueOrThrow({ where: { id: rental.userId } });
        await tx.transaction.create({
          data: {
            userId: rental.userId,
            type: 'RENTAL_CHARGE',
            amountCents: -rental.costCents,
            balanceAfterCents: user.balanceCents,
            meta: { rentalId: rental.id, service: rental.service.name },
          },
        });

        // Referral commission — 5% of the charge, capped at $1,000 lifetime
        // per referral (both figures are already publicly documented on the
        // /referral marketing page). Credited the instant the referred
        // user's rental is actually charged — there's no separate
        // pending/paid payout step, same real-time model as every other
        // transaction in this app.
        if (user.referredById) {
          const referral = await tx.referral.findUnique({ where: { referredId: user.id } });
          if (referral) {
            const REFERRAL_RATE = 0.05;
            const REFERRAL_CAP_CENTS = 100_000; // $1,000
            const commissionCents = Math.min(
              Math.round(rental.costCents * REFERRAL_RATE),
              REFERRAL_CAP_CENTS - referral.totalEarnedCents,
            );

            if (commissionCents > 0) {
              const referrer = await tx.user.update({
                where: { id: referral.referrerId },
                data: { balanceCents: { increment: commissionCents } },
              });
              await tx.transaction.create({
                data: {
                  userId: referral.referrerId,
                  type: 'REFERRAL_COMMISSION',
                  amountCents: commissionCents,
                  balanceAfterCents: referrer.balanceCents,
                  meta: { rentalId: rental.id, referredUserId: user.id },
                },
              });
              await tx.referral.update({
                where: { id: referral.id },
                data: { totalEarnedCents: { increment: commissionCents } },
              });
            }
          }
        }
      });

      await this.events.publishSmsReceived({
        userId: rental.userId,
        rentalId: rental.id,
        service: rental.service.name,
        code: result.code,
      });
      return;
    }

    if (result.status === 'cancelled') {
      await this.prisma.rental.update({ where: { id: rental.id }, data: { status: 'CANCELLED' } });
      return;
    }

    // Still waiting and not yet expired — check again after this provider's
    // own minimum interval (defaults to ~3 seconds; some providers, e.g.
    // Tell A Bot, require a longer minimum — see adapter.pollIntervalMs).
    await this.pollingQueue.add(
      'poll',
      { rentalId: rental.id },
      { delay: adapter.pollIntervalMs ?? POLL_INTERVAL_MS, removeOnComplete: true, removeOnFail: true },
    );
  }
}
