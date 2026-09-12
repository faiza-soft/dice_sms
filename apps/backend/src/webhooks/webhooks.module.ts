import { Module } from '@nestjs/common';
import { QueueModule } from '../queue/queue.module';
import { WebhookDeliveryProcessor } from './processors/webhook-delivery.processor';
import { WebhookDeliveryService } from './webhook-delivery.service';
import { WebhookEventsConsumer } from './webhook-events.consumer';
import { WebhooksController } from './webhooks.controller';
import { WebhooksService } from './webhooks.service';

@Module({
  imports: [QueueModule],
  controllers: [WebhooksController],
  providers: [
    WebhooksService,
    WebhookDeliveryService,
    WebhookEventsConsumer,
    WebhookDeliveryProcessor,
  ],
})
export class WebhooksModule {}
