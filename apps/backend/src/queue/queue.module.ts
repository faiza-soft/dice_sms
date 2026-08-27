import { BullModule } from '@nestjs/bullmq';
import { Module } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';

export const RENTAL_POLLING_QUEUE = 'rental-polling';

@Module({
  imports: [
    BullModule.forRootAsync({
      imports: [ConfigModule],
      inject: [ConfigService],
      useFactory: (config: ConfigService) => ({
        connection: { url: config.get<string>('REDIS_URL', 'redis://localhost:6379') },
      }),
    }),
    BullModule.registerQueue({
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
    }),
  ],
  exports: [BullModule],
})
export class QueueModule {}
