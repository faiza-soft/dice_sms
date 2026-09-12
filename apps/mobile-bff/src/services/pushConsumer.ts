import amqplib from 'amqplib';
import { config } from '../config';
import { coreApi } from '../coreApiClient';
import { logger } from '../logger';
import { sendPush } from './firebase';

const EXCHANGE = 'odosms.events';
const QUEUE = 'mobile-bff.sms-received';
const ROUTING_KEY = 'sms.received';

interface SmsReceivedEvent {
  userId: string;
  rentalId: string;
  service: string;
  code: string;
}

/**
 * Consumes `sms.received` domain events published by the NestJS core API
 * over RabbitMQ and turns them into FCM push notifications. This is the
 * one thing the web dashboard cannot do — it is the mobile app's main
 * value-add over polling the dashboard manually.
 */
export async function startPushConsumer(): Promise<void> {
  let connection: amqplib.ChannelModel;
  try {
    connection = await amqplib.connect(config.rabbitmqUrl);
  } catch (err) {
    // Most common at first boot: RabbitMQ's container is up but hasn't
    // finished its own startup/healthcheck yet when this service starts.
    // Retry instead of giving up permanently.
    logger.error({ err }, 'could not connect to RabbitMQ — retrying in 5s');
    setTimeout(() => void startPushConsumer(), 5000);
    return;
  }

  connection.on('error', (err) =>
    logger.error({ err }, 'RabbitMQ connection error'),
  );
  connection.on('close', () => {
    logger.warn('RabbitMQ connection closed — retrying in 5s');
    setTimeout(() => void startPushConsumer(), 5000);
  });

  const channel = await connection.createChannel();
  await channel.assertExchange(EXCHANGE, 'topic', { durable: true });
  await channel.assertQueue(QUEUE, { durable: true });
  await channel.bindQueue(QUEUE, EXCHANGE, ROUTING_KEY);
  await channel.prefetch(10);

  void channel.consume(QUEUE, (msg) => {
    if (!msg) return;
    void (async () => {
      try {
        const event = JSON.parse(msg.content.toString()) as SmsReceivedEvent;
        await handleSmsReceived(event);
        channel.ack(msg);
      } catch (err) {
        logger.error({ err }, 'failed to process sms.received event');
        // Don't requeue indefinitely on a poison message; dead-letter handling
        // can be added via a DLX exchange once volume justifies it.
        channel.nack(msg, false, false);
      }
    })();
  });

  logger.info('push consumer listening for sms.received events');
}

async function handleSmsReceived(event: SmsReceivedEvent): Promise<void> {
  const { data: devices } = await coreApi.get<{ deviceToken: string }[]>(
    `/push-devices/by-user/${event.userId}`,
  );

  await Promise.all(
    devices.map((d) =>
      sendPush(
        d.deviceToken,
        `${event.service} code received`,
        `Your verification code: ${event.code}`,
        { rentalId: event.rentalId, code: event.code },
      ),
    ),
  );
}
