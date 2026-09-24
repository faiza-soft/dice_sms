import { InjectQueue } from '@nestjs/bullmq';
import {
  Controller,
  Get,
  Logger,
  ServiceUnavailableException,
} from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import type { Queue } from 'bullmq';
import { EventsService } from './events/events.service';
import { PrismaService } from './prisma/prisma.service';
import { RENTAL_POLLING_QUEUE } from './queue/queue.module';

/**
 * Backs both the Dockerfile's own HEALTHCHECK and docker-compose.prod.yml's
 * `depends_on: backend: condition: service_healthy` gate for the frontend.
 * Previously returned `{ status: 'ok' }` unconditionally — a backend that
 * had lost its DB/Redis/RabbitMQ connection (network partition, credential
 * rotation, a dependency restart) still reported healthy, so Docker never
 * flagged it and nothing protected a fresh deploy from starting the
 * frontend atop a backend that couldn't actually serve real traffic.
 */
@ApiTags('health')
@Controller()
export class AppController {
  private readonly logger = new Logger(AppController.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly events: EventsService,
    @InjectQueue(RENTAL_POLLING_QUEUE) private readonly pollingQueue: Queue,
  ) {}

  @Get('health')
  async health() {
    const checks = {
      database: await this.checkDatabase(),
      redis: await this.checkRedis(),
      rabbitmq: this.events.isConnected(),
    };

    if (!checks.database || !checks.redis || !checks.rabbitmq) {
      this.logger.error(`Health check failing: ${JSON.stringify(checks)}`);
      throw new ServiceUnavailableException({
        status: 'unhealthy',
        service: 'backend',
        time: new Date().toISOString(),
        checks,
      });
    }

    return {
      status: 'ok',
      service: 'backend',
      time: new Date().toISOString(),
      checks,
    };
  }

  private async checkDatabase(): Promise<boolean> {
    try {
      await this.prisma.$queryRaw`SELECT 1`;
      return true;
    } catch (err) {
      this.logger.error(
        `Health check: database unreachable: ${err instanceof Error ? err.message : String(err)}`,
      );
      return false;
    }
  }

  private async checkRedis(): Promise<boolean> {
    try {
      // BullMQ v6 moved the raw Redis client off Queue itself and onto its
      // pluggable backend (v6 added non-Redis backends, e.g. Postgres) — the
      // former `queue.client` is now `queue.getBackend().client`.
      const client = await this.pollingQueue.getBackend().client;
      // BullMQ's IRedisClient abstraction documents `status` as the
      // authoritative live connection state ('ready'/'wait'/'end' at
      // minimum) — cheaper than a round-trip command, and works across
      // whichever underlying client (ioredis here) BullMQ is using.
      return client.status === 'ready';
    } catch (err) {
      this.logger.error(
        `Health check: redis unreachable: ${err instanceof Error ? err.message : String(err)}`,
      );
      return false;
    }
  }
}
