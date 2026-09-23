import { InjectQueue } from '@nestjs/bullmq';
import { Injectable, Logger } from '@nestjs/common';
import { Interval } from '@nestjs/schedule';
import { Prisma } from '@prisma/client';
import { Queue } from 'bullmq';
import { PrismaService } from '../prisma/prisma.service';
import { RENTAL_POLLING_QUEUE } from '../queue/queue.module';
import { EventsService } from './events.service';

const DISPATCH_INTERVAL_MS = 5_000;
const BATCH_SIZE = 100;

interface RentalPollEnqueuePayload {
  rentalId: string;
  delayMs: number;
}

interface AdminAuditLogPayload {
  adminId: string;
  action: string;
  target?: string;
  meta?: Record<string, unknown>;
}

/**
 * Dispatches OutboxEvent rows (docs/CODE_REVIEW.md L-6, extended by ADR-005)
 * to whichever sink their routingKey names, and stamps publishedAt only once
 * that sink confirms it actually took the row — a row written while its
 * target was down/slow (RabbitMQ, Redis/BullMQ, or Postgres for the audit
 * log itself) sits unpublished and gets retried on the next tick instead of
 * being silently dropped or, worse, silently lost the way a direct call
 * would have been.
 *
 *  - 'rental.poll.enqueue': written by RentalsService.persistRentalTx() in
 *    the same transaction as the Rental row — this is the durability
 *    backstop behind create()'s own fast-path direct enqueue (which claims
 *    the row itself on success, so this branch only ever runs for a row the
 *    fast path never got to, or failed at).
 *  - 'admin.audit.log': written by money-critical admin mutations (e.g.
 *    AdminPaymentsService.refundRental) in the same transaction as the
 *    mutation itself, so a transient AdminAuditLog insert failure can never
 *    turn an already-committed refund into an apparent 500 to the caller —
 *    the audit row is written here, asynchronously, instead.
 *  - anything else: the original RabbitMQ publish via EventsService.
 *
 * A plain @Interval rather than a clock-aligned @Cron: this needs to drain
 * quickly once a downed dependency recovers, not wait for the next minute
 * boundary.
 */
@Injectable()
export class OutboxDispatcherCron {
  private readonly logger = new Logger(OutboxDispatcherCron.name);
  // Guards against two ticks overlapping if one's DB + dispatch work
  // outlives the interval, rather than actually queueing a backlog of
  // concurrent runs.
  private running = false;

  constructor(
    private readonly prisma: PrismaService,
    private readonly events: EventsService,
    @InjectQueue(RENTAL_POLLING_QUEUE) private readonly pollingQueue: Queue,
  ) {}

  @Interval(DISPATCH_INTERVAL_MS)
  async dispatch(): Promise<void> {
    if (this.running) return;
    this.running = true;
    try {
      const pending = await this.prisma.outboxEvent.findMany({
        where: { publishedAt: null },
        orderBy: { createdAt: 'asc' },
        take: BATCH_SIZE,
      });

      for (const row of pending) {
        // Claimed before dispatching, not after — with more than one
        // backend replica (or an old+new pod overlapping mid-deploy), two
        // ticks could otherwise both read this same unpublished row and
        // both act on it, duplicating the side effect downstream (a second
        // BullMQ job, a second audit row, a second webhook delivery). A
        // claim of 0 rows means another replica's tick — or, for
        // 'rental.poll.enqueue', RentalsService's own fast-path enqueue —
        // already has it.
        const claimed = await this.prisma.outboxEvent.updateMany({
          where: { id: row.id, publishedAt: null },
          data: { publishedAt: new Date() },
        });
        if (claimed.count === 0) continue;

        const dispatched = await this.dispatchOne(row.routingKey, row.payload);
        if (!dispatched) {
          // Target still down — revert the claim so this row is retried
          // (rather than falsely sitting marked "sent"), then stop this
          // tick instead of burning through the rest of the batch; the
          // next tick retries from this same oldest unpublished row.
          await this.prisma.outboxEvent.update({
            where: { id: row.id },
            data: { publishedAt: null },
          });
          break;
        }
      }
    } catch (err) {
      this.logger.error(
        `Outbox dispatch tick failed: ${err instanceof Error ? err.message : String(err)}`,
      );
    } finally {
      this.running = false;
    }
  }

  private async dispatchOne(
    routingKey: string,
    payload: unknown,
  ): Promise<boolean> {
    if (routingKey === 'rental.poll.enqueue') {
      const { rentalId, delayMs } = payload as RentalPollEnqueuePayload;
      try {
        await this.pollingQueue.add(
          'poll',
          { rentalId },
          {
            // Same deterministic id as every other enqueue site (ADR-005)
            // — if RentalsService's own fast-path already added this exact
            // job and it's still in Redis, this is a safe no-op, not a
            // duplicate.
            jobId: `poll_${rentalId}`,
            delay: delayMs,
            removeOnComplete: true,
            removeOnFail: true,
          },
        );
        return true;
      } catch (err) {
        this.logger.error(
          `Failed to enqueue poll job from outbox for rental ${rentalId}: ${err instanceof Error ? err.message : String(err)}`,
        );
        return false;
      }
    }

    if (routingKey === 'admin.audit.log') {
      const { adminId, action, target, meta } = payload as AdminAuditLogPayload;
      try {
        await this.prisma.adminAuditLog.create({
          data: {
            adminId,
            action,
            target,
            meta: meta as Prisma.InputJsonValue | undefined,
          },
        });
        return true;
      } catch (err) {
        this.logger.error(
          `Failed to write durable audit log (action=${action}, target=${target}): ${err instanceof Error ? err.message : String(err)}`,
        );
        return false;
      }
    }

    return this.events.publish(routingKey, payload as Record<string, unknown>);
  }
}
