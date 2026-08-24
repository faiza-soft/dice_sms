import { Injectable, Logger, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import * as amqp from 'amqplib';

const EXCHANGE = 'odosms.events';

/**
 * Publishes domain events onto the `odosms.events` topic exchange. The
 * mobile-bff's push consumer (apps/mobile-bff/src/services/pushConsumer.ts)
 * binds a queue to the `sms.received` routing key from this same exchange —
 * keep the exchange name and event shape in sync with that file.
 */
@Injectable()
export class EventsService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(EventsService.name);
  // amqplib's connect() resolves a ChannelModel (the connection wrapper),
  // not the lower-level Connection type — using the wrong one here is what
  // was breaking .createChannel()/.close() at compile time.
  private connection: amqp.ChannelModel | null = null;
  private channel: amqp.Channel | null = null;

  constructor(private readonly config: ConfigService) {}

  async onModuleInit() {
    const url = this.config.get<string>('RABBITMQ_URL', 'amqp://guest:guest@localhost:5672');
    try {
      this.connection = await amqp.connect(url);
      this.channel = await this.connection.createChannel();
      await this.channel.assertExchange(EXCHANGE, 'topic', { durable: true });
      this.logger.log('Connected to RabbitMQ for domain event publishing');
    } catch (err) {
      this.logger.error(`Could not connect to RabbitMQ — events will be dropped: ${err}`);
    }
  }

  async onModuleDestroy() {
    await this.channel?.close();
    await this.connection?.close();
  }

  async publish(routingKey: string, payload: Record<string, unknown>): Promise<void> {
    if (!this.channel) {
      this.logger.warn(`No RabbitMQ channel — dropping event ${routingKey}`);
      return;
    }
    this.channel.publish(EXCHANGE, routingKey, Buffer.from(JSON.stringify(payload)), {
      persistent: true,
      contentType: 'application/json',
    });
  }

  publishSmsReceived(payload: { userId: string; rentalId: string; service: string; code: string }) {
    return this.publish('sms.received', payload);
  }
}
