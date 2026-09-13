import { OutboxDispatcherCron } from './outbox-dispatcher.cron';

/**
 * Covers the L-6 fix itself: an OutboxEvent row written while RabbitMQ was
 * down must actually get published (and marked publishedAt) once the broker
 * comes back, and must not be marked sent — or block the rest of the
 * process — while it's still down. Also covers the follow-up fix
 * (docs/AUDIT_FINDINGS_2026-09-13.md #1.6): rows are claimed via a
 * conditional updateMany *before* publishing, not stamped afterward, so two
 * backend replicas racing the same tick can't both publish the same row.
 */
describe('OutboxDispatcherCron', () => {
  let prisma: any;
  let events: any;
  let cron: OutboxDispatcherCron;

  function row(overrides: Record<string, unknown> = {}) {
    return {
      id: 'outbox-1',
      routingKey: 'sms.received',
      payload: { userId: 'user-1', rentalId: 'rental-1', code: '123456' },
      createdAt: new Date(),
      publishedAt: null,
      ...overrides,
    };
  }

  beforeEach(() => {
    prisma = {
      outboxEvent: {
        findMany: jest.fn().mockResolvedValue([]),
        updateMany: jest.fn().mockResolvedValue({ count: 1 }),
        update: jest.fn(),
      },
    };
    events = { publish: jest.fn().mockResolvedValue(true) };
    cron = new OutboxDispatcherCron(prisma, events);
  });

  it('does nothing when there are no unpublished rows', async () => {
    await cron.dispatch();
    expect(events.publish).not.toHaveBeenCalled();
    expect(prisma.outboxEvent.updateMany).not.toHaveBeenCalled();
  });

  it('claims each pending row before publishing it, and never reverts on success', async () => {
    prisma.outboxEvent.findMany.mockResolvedValue([row()]);

    await cron.dispatch();

    expect(prisma.outboxEvent.updateMany).toHaveBeenCalledWith({
      where: { id: 'outbox-1', publishedAt: null },
      data: { publishedAt: expect.any(Date) },
    });
    expect(events.publish).toHaveBeenCalledWith('sms.received', row().payload);
    expect(prisma.outboxEvent.update).not.toHaveBeenCalled(); // no revert needed
  });

  it('skips a row another replica already claimed this tick, without publishing it', async () => {
    prisma.outboxEvent.findMany.mockResolvedValue([row()]);
    prisma.outboxEvent.updateMany.mockResolvedValue({ count: 0 }); // lost the claim race

    await cron.dispatch();

    expect(events.publish).not.toHaveBeenCalled();
    expect(prisma.outboxEvent.update).not.toHaveBeenCalled();
  });

  it('stops the batch and reverts the claim the moment the broker is still down', async () => {
    prisma.outboxEvent.findMany.mockResolvedValue([
      row({ id: 'outbox-1' }),
      row({ id: 'outbox-2' }),
    ]);
    events.publish.mockResolvedValue(false); // no channel

    await cron.dispatch();

    expect(events.publish).toHaveBeenCalledTimes(1); // never even tries row 2
    expect(prisma.outboxEvent.updateMany).toHaveBeenCalledTimes(1); // row 2 never gets claimed either
    expect(prisma.outboxEvent.update).toHaveBeenCalledWith({
      where: { id: 'outbox-1' },
      data: { publishedAt: null }, // reverted, not falsely left "sent"
    });
  });

  it('keeps publishing later rows in the batch after an earlier one succeeds', async () => {
    prisma.outboxEvent.findMany.mockResolvedValue([
      row({ id: 'outbox-1' }),
      row({ id: 'outbox-2' }),
    ]);

    await cron.dispatch();

    expect(events.publish).toHaveBeenCalledTimes(2);
    expect(prisma.outboxEvent.updateMany).toHaveBeenCalledTimes(2);
    expect(prisma.outboxEvent.update).not.toHaveBeenCalled();
  });

  it('does not throw when a tick fails outright (e.g. DB unreachable)', async () => {
    prisma.outboxEvent.findMany.mockRejectedValue(new Error('db down'));
    await expect(cron.dispatch()).resolves.toBeUndefined();
  });

  it('ignores a concurrent tick while one is already running', async () => {
    let resolveFindMany!: (rows: unknown[]) => void;
    prisma.outboxEvent.findMany.mockReturnValue(
      new Promise((resolve) => {
        resolveFindMany = resolve;
      }),
    );

    const first = cron.dispatch();
    const second = cron.dispatch(); // should return immediately, not re-enter
    resolveFindMany([]);
    await Promise.all([first, second]);

    expect(prisma.outboxEvent.findMany).toHaveBeenCalledTimes(1);
  });
});
