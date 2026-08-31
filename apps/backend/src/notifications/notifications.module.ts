import { Module } from '@nestjs/common';
import { NotificationsController } from './notifications.controller';
import { NotificationsEventsConsumer } from './notifications-events.consumer';
import { NotificationsService } from './notifications.service';

@Module({
  controllers: [NotificationsController],
  providers: [NotificationsService, NotificationsEventsConsumer],
})
export class NotificationsModule {}
