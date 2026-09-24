import type { ConfigService } from '@nestjs/config';
import * as amqp from 'amqplib';
import { EventsService } from './events.service';

jest.mock('amqplib');

/**
 * Covers the /health check's isConnected() contract, publish()'s
 * false-on-no-channel fallback (OutboxDispatcherCron's retry signal), and
 * subscribe()'s ack/nack-on-error behavior — none of this had test coverage
 * before, despite being the sole transport for every domain event
 * (SMS-received webhooks/push, referral commissions, LTR lifecycle).
 */
describe('EventsService', () => {
  let config: jest.Mocked<ConfigService>;
  let service: EventsService;

  const makeChannel = () => ({
    assertExchange: jest.fn().mockResolvedValue(undefined),
    assertQueue: jest.fn().mockResolvedValue(undefined),
    bindQueue: jest.fn().mockResolvedValue(undefined),
    prefetch: jest.fn().mockResolvedValue(undefined),
    publish: jest.fn(),
    consume: jest.fn(),
    ack: jest.fn(),
    nack: jest.fn(),
    close: jest.fn().mockResolvedValue(undefined),
  });

  beforeEach(() => {
    jest.clearAllMocks();
    config = {
      get: jest.fn().mockReturnValue('amqp://guest:guest@localhost:5672'),
    } as unknown as jest.Mocked<ConfigService>;
    service = new EventsService(config);
  });

  describe('isConnected', () => {
    it('is false before onModuleInit has run', () => {
      expect(service.isConnected()).toBe(false);
    });

    it('is false when the broker connection fails', async () => {
      (amqp.connect as jest.Mock).mockRejectedValue(new Error('ECONNREFUSED'));

      await service.onModuleInit();

      expect(service.isConnected()).toBe(false);
    });

    it('is true once connect + createChannel succeed', async () => {
      const channel = makeChannel();
      (amqp.connect as jest.Mock).mockResolvedValue({
        createChannel: jest.fn().mockResolvedValue(channel),
        close: jest.fn().mockResolvedValue(undefined),
      });

      await service.onModuleInit();

      expect(service.isConnected()).toBe(true);
      expect(channel.assertExchange).toHaveBeenCalledWith(
        'odosms.events',
        'topic',
        { durable: true },
      );
    });
  });

  describe('publish', () => {
    it('returns false and does not throw when there is no channel', async () => {
      const result = await service.publish('sms.received', { rentalId: 'r1' });

      expect(result).toBe(false);
    });

    it('publishes onto the exchange and returns true when connected', async () => {
      const channel = makeChannel();
      (amqp.connect as jest.Mock).mockResolvedValue({
        createChannel: jest.fn().mockResolvedValue(channel),
        close: jest.fn().mockResolvedValue(undefined),
      });
      await service.onModuleInit();

      const result = await service.publish('sms.received', { rentalId: 'r1' });

      expect(result).toBe(true);
      expect(channel.publish).toHaveBeenCalledWith(
        'odosms.events',
        'sms.received',
        Buffer.from(JSON.stringify({ rentalId: 'r1' })),
        { persistent: true, contentType: 'application/json' },
      );
    });
  });

  describe('subscribe', () => {
    it('warns and returns without asserting a queue when there is no channel', async () => {
      (amqp.connect as jest.Mock).mockRejectedValue(new Error('ECONNREFUSED'));
      await service.onModuleInit(); // resolves `ready` with channel still null

      const handler = jest.fn();
      await service.subscribe('q1', 'sms.received', handler);

      expect(handler).not.toHaveBeenCalled();
    });

    it('binds the queue and acks after the handler resolves', async () => {
      const channel = makeChannel();
      (amqp.connect as jest.Mock).mockResolvedValue({
        createChannel: jest.fn().mockResolvedValue(channel),
        close: jest.fn().mockResolvedValue(undefined),
      });
      await service.onModuleInit();

      const handler = jest.fn().mockResolvedValue(undefined);
      await service.subscribe('q1', 'sms.received', handler);

      expect(channel.assertQueue).toHaveBeenCalledWith('q1', { durable: true });
      expect(channel.bindQueue).toHaveBeenCalledWith(
        'q1',
        'odosms.events',
        'sms.received',
      );

      const consumeCallback = channel.consume.mock.calls[0][1] as (
        msg: unknown,
      ) => void;
      const payload = { rentalId: 'r1' };
      const msg = { content: Buffer.from(JSON.stringify(payload)) };
      consumeCallback(msg);
      await Promise.resolve(); // let the IIFE's microtask run
      await Promise.resolve();

      expect(handler).toHaveBeenCalledWith(payload);
      expect(channel.ack).toHaveBeenCalledWith(msg);
      expect(channel.nack).not.toHaveBeenCalled();
    });

    it('nacks without requeue when the handler throws (a poison message is not retried indefinitely)', async () => {
      const channel = makeChannel();
      (amqp.connect as jest.Mock).mockResolvedValue({
        createChannel: jest.fn().mockResolvedValue(channel),
        close: jest.fn().mockResolvedValue(undefined),
      });
      await service.onModuleInit();

      const handler = jest.fn().mockRejectedValue(new Error('handler blew up'));
      await service.subscribe('q1', 'sms.received', handler);

      const consumeCallback = channel.consume.mock.calls[0][1] as (
        msg: unknown,
      ) => void;
      const msg = { content: Buffer.from(JSON.stringify({})) };
      consumeCallback(msg);
      await Promise.resolve();
      await Promise.resolve();
      await Promise.resolve();

      expect(channel.nack).toHaveBeenCalledWith(msg, false, false);
      expect(channel.ack).not.toHaveBeenCalled();
    });
  });

  describe('onModuleDestroy', () => {
    it('closes the channel and connection when connected', async () => {
      const channel = makeChannel();
      const connectionClose = jest.fn().mockResolvedValue(undefined);
      (amqp.connect as jest.Mock).mockResolvedValue({
        createChannel: jest.fn().mockResolvedValue(channel),
        close: connectionClose,
      });
      await service.onModuleInit();

      await service.onModuleDestroy();

      expect(channel.close).toHaveBeenCalled();
      expect(connectionClose).toHaveBeenCalled();
    });

    it('does not throw when nothing ever connected', async () => {
      await expect(service.onModuleDestroy()).resolves.toBeUndefined();
    });
  });
});
