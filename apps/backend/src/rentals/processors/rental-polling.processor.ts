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
        await tx.smsCode.create({
          data: { rentalId: rental.id, code: result.code!, fullText: result.fullText },
        });
        await tx.rental.update({ where: { id: rental.id }, data: { status: 'RECEIVED' } });

        const user = await tx.user.update({
          where: { id: rental.userId },
          data: { balanceCents: { decrement: rental.costCents } },
        });

        await tx.transaction.create({
          data: {
            userId: rental.userId,
            type: 'RENTAL_CHARGE',
            amountCents: -rental.costCents,
            balanceAfterCents: user.balanceCents,
            meta: { rentalId: rental.id, service: rental.service.name },
          },
        });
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
