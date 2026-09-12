import {
  Injectable,
  Logger,
  OnModuleDestroy,
  OnModuleInit,
} from '@nestjs/common';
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
  // subscribe() can be called by another module's OnModuleInit before this
  // one has necessarily finished connecting — Nest doesn't guarantee
  // cross-module onModuleInit ordering just because of a constructor
  // dependency — so subscribe() awaits this instead of racing the channel.
  private ready: Promise<void>;
  private resolveReady!: () => void;

  constructor(private readonly config: ConfigService) {
    this.ready = new Promise((resolve) => {
      this.resolveReady = resolve;
    });
  }

  async onModuleInit() {
    const url = this.config.get<string>(
      'RABBITMQ_URL',
      'amqp://guest:guest@localhost:5672',
    );
    try {
      this.connection = await amqp.connect(url);
      this.channel = await this.connection.createChannel();
      await this.channel.assertExchange(EXCHANGE, 'topic', { durable: true });
      this.logger.log('Connected to RabbitMQ for domain event publishing');
    } catch (err) {
      this.logger.error(
        `Could not connect to RabbitMQ — events will be dropped: ${err}`,
      );
    } finally {
      // Resolve either way — a subscriber waiting on this should see the
      // (still-null) channel and log its own warning rather than hang
      // forever if RabbitMQ never comes up.
      this.resolveReady();
    }
  }

  async onModuleDestroy() {
    await this.channel?.close();
    await this.connection?.close();
  }

  async publish(
    routingKey: string,
    payload: Record<string, unknown>,
  ): Promise<void> {
    if (!this.channel) {
      this.logger.warn(`No RabbitMQ channel — dropping event ${routingKey}`);
      return;
    }
    this.channel.publish(
      EXCHANGE,
      routingKey,
      Buffer.from(JSON.stringify(payload)),
      {
        persistent: true,
        contentType: 'application/json',
      },
    );
  }

  publishSmsReceived(payload: {
    userId: string;
    rentalId: string;
    service: string;
    code: string;
  }) {
    return this.publish('sms.received', payload);
  }

  /**
   * Binds `queueName` to `routingKey` on the same exchange/connection this
   * service already publishes on, and hands every message body (parsed
   * JSON) to `handler`. Acks on success; on a thrown error, nacks without
   * requeue — same "don't requeue a poison message indefinitely" choice
   * the mobile-bff's own pushConsumer.ts already makes for this exchange.
   */
  async subscribe<T = Record<string, unknown>>(
    queueName: string,
    routingKey: string,
    handler: (payload: T) => Promise<void>,
  ): Promise<void> {
    await this.ready;
    if (!this.channel) {
      this.logger.warn(
        `No RabbitMQ channel — "${queueName}" will never receive "${routingKey}" events`,
      );
      return;
    }

    await this.channel.assertQueue(queueName, { durable: true });
    await this.channel.bindQueue(queueName, EXCHANGE, routingKey);
    // Channel-wide QoS — fine while this is the only consumer sharing the
    // publish channel; revisit with a dedicated channel per consumer if a
    // second subscribe() call ever needs a different backpressure limit.
    await this.channel.prefetch(10);

    // amqplib's consume() callback is void-returning; run the async work in
    // a self-contained IIFE (every path is inside the try/catch, so it never
    // rejects) rather than handing consume() a promise it would ignore.
    this.channel.consume(queueName, (msg) => {
      if (!msg) return;
      void (async () => {
        try {
          const payload = JSON.parse(msg.content.toString()) as T;
          await handler(payload);
          this.channel!.ack(msg);
        } catch (err) {
          this.logger.error(
            `Handler for "${routingKey}" on queue "${queueName}" failed: ${err}`,
          );
          this.channel!.nack(msg, false, false);
        }
      })();
    });
  }
}
