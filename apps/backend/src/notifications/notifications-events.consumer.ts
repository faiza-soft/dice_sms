import { Injectable, Logger, OnModuleInit } from '@nestjs/common';
import { EventsService } from '../events/events.service';
import { PrismaService } from '../prisma/prisma.service';

interface SmsReceivedEvent {
  userId: string;
  rentalId: string;
  service: string;
  code: string;
}

/**
 * Turns `sms.received` domain events into an in-app Notification row —
 * same RabbitMQ exchange/event WebhookEventsConsumer already consumes, a
 * second independent subscriber on the same routing key (each gets its
 * own queue via EventsService.subscribe, so one failing never blocks the
 * other). Backs the dashboard TopBar's bell icon, previously a dead button
 * with no data behind it at all.
 *
 * The other three NotificationType values (REFERRAL_COMMISSION,
 * LTR_RENEWED, LTR_EXPIRED) aren't event-driven like this one — they're
 * created inline at the one shared place each already happens
 * (referral-commission.ts, ltr-billing.cron.ts) rather than through a
 * second RabbitMQ round-trip for something already inside a DB transaction.
 */
@Injectable()
export class NotificationsEventsConsumer implements OnModuleInit {
  private readonly logger = new Logger(NotificationsEventsConsumer.name);

  constructor(
    private readonly events: EventsService,
    private readonly prisma: PrismaService,
  ) {}

  async onModuleInit() {
    await this.events.subscribe<SmsReceivedEvent>(
      'core.notifications',
      'sms.received',
      this.handleSmsReceived.bind(this),
    );
  }

  private async handleSmsReceived(event: SmsReceivedEvent): Promise<void> {
    await this.prisma.notification.create({
      data: {
        userId: event.userId,
        type: 'SMS_RECEIVED',
        title: `${event.service} code received`,
        body: `Your verification code: ${event.code}`,
        meta: { rentalId: event.rentalId, code: event.code },
      },
    });
    this.logger.log(
      `Created SMS_RECEIVED notification for user ${event.userId}, rental ${event.rentalId}`,
    );
  }
}
