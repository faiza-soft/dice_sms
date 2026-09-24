import { ServiceUnavailableException } from '@nestjs/common';
import { AppController } from './app.controller';

/**
 * ADR-008 regression coverage — the actual bug: /health returned
 * { status: 'ok' } unconditionally with zero checks against Postgres/Redis/
 * RabbitMQ, so a backend that had lost any of those connections still
 * reported healthy to both Docker's HEALTHCHECK and docker-compose.prod.yml's
 * frontend startup gate.
 */
describe('AppController', () => {
  let prisma: any;
  let events: any;
  let pollingQueue: any;
  let controller: AppController;

  beforeEach(() => {
    prisma = { $queryRaw: jest.fn().mockResolvedValue([{ '?column?': 1 }]) };
    events = { isConnected: jest.fn().mockReturnValue(true) };
    // BullMQ v6 moved the raw Redis client off Queue onto its pluggable
    // backend — see app.controller.ts's checkRedis().
    pollingQueue = {
      getBackend: jest
        .fn()
        .mockReturnValue({ client: Promise.resolve({ status: 'ready' }) }),
    };
    controller = new AppController(prisma, events, pollingQueue);
  });

  describe('health', () => {
    it('returns ok with all checks true when the database, redis, and rabbitmq are all reachable', async () => {
      const result = await controller.health();

      expect(result).toMatchObject({
        status: 'ok',
        service: 'backend',
        checks: { database: true, redis: true, rabbitmq: true },
      });
    });

    it('throws ServiceUnavailableException when the database is unreachable', async () => {
      prisma.$queryRaw.mockRejectedValue(new Error('connection refused'));

      await expect(controller.health()).rejects.toThrow(
        ServiceUnavailableException,
      );
    });

    it('throws ServiceUnavailableException when redis is unreachable', async () => {
      pollingQueue.getBackend.mockReturnValue({
        client: Promise.resolve({ status: 'wait' }),
      });
      controller = new AppController(prisma, events, pollingQueue);

      await expect(controller.health()).rejects.toThrow(
        ServiceUnavailableException,
      );
    });

    it('throws ServiceUnavailableException when rabbitmq is not connected', async () => {
      events.isConnected.mockReturnValue(false);

      await expect(controller.health()).rejects.toThrow(
        ServiceUnavailableException,
      );
    });

    it('reports which specific dependency failed in the exception response', async () => {
      prisma.$queryRaw.mockRejectedValue(new Error('connection refused'));

      try {
        await controller.health();
        throw new Error('expected health() to throw');
      } catch (err) {
        expect(err).toBeInstanceOf(ServiceUnavailableException);
        const response = (err as ServiceUnavailableException).getResponse() as {
          checks: { database: boolean; redis: boolean; rabbitmq: boolean };
        };
        expect(response.checks).toEqual({
          database: false,
          redis: true,
          rabbitmq: true,
        });
      }
    });
  });
});
