import { Global, Module } from '@nestjs/common';
import { EventsService } from './events.service';
import { OutboxDispatcherCron } from './outbox-dispatcher.cron';

@Global()
@Module({
  providers: [EventsService, OutboxDispatcherCron],
  exports: [EventsService],
})
export class EventsModule {}
