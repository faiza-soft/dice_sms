import { Processor, WorkerHost } from '@nestjs/bullmq';
import { Logger } from '@nestjs/common';
import { Job } from 'bullmq';
import { WEBHOOK_DELIVERY_QUEUE } from '../../queue/queue.module';
import { WebhookDeliveryService } from '../webhook-delivery.service';
import type { WebhookDeliveryJobData } from '../webhook-delivery-job.interface';

/**
 * Consumes jobs enqueued by WebhookEventsConsumer. Throwing on a failed
 * delivery is deliberate — it's what makes BullMQ apply this queue's
 * defaultJobOptions retry/backoff (see queue.module.ts) instead of the
 * job silently vanishing after one failed attempt.
 */
@Processor(WEBHOOK_DELIVERY_QUEUE)
export class WebhookDeliveryProcessor extends WorkerHost {
  private readonly logger = new Logger(WebhookDeliveryProcessor.name);

  constructor(private readonly delivery: WebhookDeliveryService) {
    super();
  }

  async process(job: Job<WebhookDeliveryJobData>): Promise<void> {
    const { url, secret, payload } = job.data;
    const result = await this.delivery.deliver(url, secret, payload);

    if (!result.ok) {
      throw new Error(
        result.error ?? `Webhook delivery failed with status ${result.status}`,
      );
    }
    const eventName =
      typeof payload.event === 'string' ? payload.event : 'event';
    this.logger.log(
      `Delivered ${eventName} to ${url} (attempt ${job.attemptsMade + 1}, status ${result.status})`,
    );
  }
}
