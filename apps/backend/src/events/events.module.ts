import { Global, Module } from '@nestjs/common';
import { QueueModule } from '../queue/queue.module';
import { EventsService } from './events.service';
import { OutboxDispatcherCron } from './outbox-dispatcher.cron';

@Global()
@Module({
  // OutboxDispatcherCron dispatches 'rental.poll.enqueue' outbox rows onto
  // the BullMQ polling queue (ADR-005), alongside its existing RabbitMQ
  // publish for every other routing key — needs the queue registered here.
  imports: [QueueModule],
  providers: [EventsService, OutboxDispatcherCron],
  exports: [EventsService],
})
export class EventsModule {}
