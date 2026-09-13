import { Injectable, Logger } from '@nestjs/common';
import { Interval } from '@nestjs/schedule';
import { PrismaService } from '../prisma/prisma.service';
import { EventsService } from './events.service';

const DISPATCH_INTERVAL_MS = 5_000;
const BATCH_SIZE = 100;

/**
 * Publishes OutboxEvent rows (docs/CODE_REVIEW.md L-6) onto RabbitMQ and
 * stamps publishedAt only once EventsService confirms the channel actually
 * took the message — a row written while the broker was down (e.g. by
 * RentalPollingProcessor, in the same transaction as the SmsCode it
 * accompanies) sits unpublished and gets retried on the next tick instead of
 * being silently dropped the way a direct EventsService.publish() call would
 * have been.
 *
 * A plain @Interval rather than a clock-aligned @Cron: this needs to drain
 * quickly once the broker recovers, not wait for the next minute boundary.
 */
@Injectable()
export class OutboxDispatcherCron {
  private readonly logger = new Logger(OutboxDispatcherCron.name);
  // Guards against two ticks overlapping if one's DB + publish work outlives
  // the interval, rather than actually queueing a backlog of concurrent runs.
  private running = false;

  constructor(
    private readonly prisma: PrismaService,
    private readonly events: EventsService,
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
        // Claimed before publishing, not after — with more than one backend
        // replica (or an old+new pod overlapping mid-deploy), two ticks
        // could otherwise both read this same unpublished row and both
        // publish it, duplicating the webhook delivery / notification
        // downstream. A claim of 0 rows means another replica's tick
        // already has it.
        const claimed = await this.prisma.outboxEvent.updateMany({
          where: { id: row.id, publishedAt: null },
          data: { publishedAt: new Date() },
        });
        if (claimed.count === 0) continue;

        const sent = await this.events.publish(
          row.routingKey,
          row.payload as Record<string, unknown>,
        );
        if (!sent) {
          // Broker still down — revert the claim so this row is retried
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
}
