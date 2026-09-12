import { BullModule } from '@nestjs/bullmq';
import { Module } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';

export const RENTAL_POLLING_QUEUE = 'rental-polling';
export const WEBHOOK_DELIVERY_QUEUE = 'webhook-delivery';

@Module({
  imports: [
    BullModule.forRootAsync({
      imports: [ConfigModule],
      inject: [ConfigService],
      useFactory: (config: ConfigService) => ({
        connection: {
          url: config.get<string>('REDIS_URL', 'redis://localhost:6379'),
        },
      }),
    }),
    BullModule.registerQueue(
      {
        name: RENTAL_POLLING_QUEUE,
        // A transient provider hiccup (timeout, unexpected 5xx) used to kill
        // the poll chain outright — the job failed once, removeOnFail
        // deleted it, and nothing ever re-checked that rental again. A few
        // backed-off retries give the provider a chance to recover before
        // this worker gives up on a rental for good.
        defaultJobOptions: {
          attempts: 5,
          backoff: { type: 'exponential', delay: 3_000 },
        },
      },
      {
        name: WEBHOOK_DELIVERY_QUEUE,
        // A user's own server is a much less reliable target than our own
        // provider integration — give it more attempts and a slower ramp
        // (docs/05-api/webhooks.md documents "retry-with-backoff on
        // non-2xx" as the intended contract) before giving up on a delivery.
        defaultJobOptions: {
          attempts: 6,
          backoff: { type: 'exponential', delay: 5_000 },
        },
      },
    ),
  ],
  exports: [BullModule],
})
export class QueueModule {}
