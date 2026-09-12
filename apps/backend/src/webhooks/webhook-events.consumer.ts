import { InjectQueue } from '@nestjs/bullmq';
import { Injectable, Logger, OnModuleInit } from '@nestjs/common';
import { Queue } from 'bullmq';
import { EventsService } from '../events/events.service';
import { WEBHOOK_DELIVERY_QUEUE } from '../queue/queue.module';
import { WebhooksService } from './webhooks.service';

interface SmsReceivedEvent {
  userId: string;
  rentalId: string;
  service: string;
  code: string;
}

/**
 * Turns `sms.received` domain events (published by RentalPollingProcessor
 * over RabbitMQ — the same exchange the mobile-bff's push consumer binds
 * to) into queued webhook deliveries. Fills docs/05-api/webhooks.md's
 * "no delivery code exists" gap — the Webhook table and the Profile page's
 * URL field already existed with nothing behind them.
 */
@Injectable()
export class WebhookEventsConsumer implements OnModuleInit {
  private readonly logger = new Logger(WebhookEventsConsumer.name);

  constructor(
    private readonly events: EventsService,
    private readonly webhooks: WebhooksService,
    @InjectQueue(WEBHOOK_DELIVERY_QUEUE) private readonly deliveryQueue: Queue,
  ) {}

  async onModuleInit() {
    await this.events.subscribe<SmsReceivedEvent>(
      'core.webhook-delivery',
      'sms.received',
      this.handleSmsReceived.bind(this),
    );
  }

  private async handleSmsReceived(event: SmsReceivedEvent): Promise<void> {
    const webhook = await this.webhooks.findMineForDelivery(event.userId);
    if (!webhook) return; // most users never configure one — this is the common case, not a warning-worthy miss

    await this.deliveryQueue.add('deliver', {
      url: webhook.url,
      secret: webhook.secretHash,
      payload: {
        event: 'sms.received',
        rentalId: event.rentalId,
        service: event.service,
        code: event.code,
        timestamp: new Date().toISOString(),
      },
    });
    this.logger.log(
      `Queued webhook delivery for user ${event.userId}, rental ${event.rentalId}`,
    );
  }
}
