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
        const sent = await this.events.publish(
          row.routingKey,
          row.payload as Record<string, unknown>,
        );
        if (!sent) {
          // Broker still down — stop this tick instead of burning through
          // the rest of the batch; the next tick retries from this same
          // oldest unpublished row.
          break;
        }
        await this.prisma.outboxEvent.update({
          where: { id: row.id },
          data: { publishedAt: new Date() },
        });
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
