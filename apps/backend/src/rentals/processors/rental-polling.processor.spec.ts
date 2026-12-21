import { RentalPollingProcessor } from './rental-polling.processor';

/**
 * Covers the "no code, no charge" guarantee's other half — RentalsService
 * (already tested) only covers rejection paths at *creation* time; this is
 * where a code actually turns into (or doesn't turn into) a real charge.
 * Not in TESTING_STRATEGY.md's original §3 list by name, but squarely the
 * same priority #2 risk ("a bug here either loses revenue... or breaks the
 * core promise") the doc calls out RentalsService for.
 */
describe('RentalPollingProcessor', () => {
  let prisma: any;
  let providerRouter: any;
  let pollingQueue: any;
  let adapter: any;
  let processor: RentalPollingProcessor;

  const baseRental = {
    id: 'rental-1',
    userId: 'user-1',
    status: 'WAITING',
    isLtr: false,
    costCents: 50,
    providerAccountId: 'acc-1',
    providerActivationId: 'act-1',
    expiresAt: new Date(Date.now() + 60_000), // not yet expired
    service: { name: 'Craigslist' },
    providerAccount: { providerName: 'mock' },
  };

  beforeEach(() => {
    prisma = {
      rental: {
        findUnique: jest.fn(),
        update: jest.fn(),
        updateMany: jest.fn().mockResolvedValue({ count: 1 }),
      },
      smsCode: {
        create: jest.fn(),
        createMany: jest.fn().mockResolvedValue({ count: 1 }),
      },
      outboxEvent: { create: jest.fn() },
      user: {
        updateMany: jest.fn().mockResolvedValue({ count: 1 }),
        update: jest
          .fn()
          .mockResolvedValue({ id: 'referrer-1', balanceCents: 100 }),
        findUniqueOrThrow: jest.fn().mockResolvedValue({
          id: 'user-1',
          balanceCents: 950,
          referredById: null,
        }),
      },
      transaction: { create: jest.fn() },
      notification: { create: jest.fn() },
      referral: {
        findUnique: jest.fn().mockResolvedValue(null), // no referrer by default
        update: jest.fn(),
        updateMany: jest.fn().mockResolvedValue({ count: 1 }),
      },
      $transaction: jest.fn((cb: (tx: unknown) => Promise<unknown>) =>
        cb(prisma),
      ),
    };
    adapter = {
      name: 'mock',
      getStatus: jest.fn(),
      cancel: jest.fn().mockResolvedValue(undefined),
      pollIntervalMs: undefined,
    };
    providerRouter = { getByProviderName: jest.fn().mockReturnValue(adapter) };
    pollingQueue = { add: jest.fn().mockResolvedValue(undefined) };

    processor = new RentalPollingProcessor(
      prisma,
      providerRouter,
      pollingQueue,
    );
  });

  function job(data: Record<string, unknown> = {}) {
    return { data: { rentalId: 'rental-1', ...data } } as any;
  }

  it('does nothing when the rental no longer exists', async () => {
    prisma.rental.findUnique.mockResolvedValue(null);
    await processor.process(job());
    expect(adapter.getStatus).not.toHaveBeenCalled();
    expect(pollingQueue.add).not.toHaveBeenCalled();
  });

  it('does nothing when the rental is no longer WAITING (already resolved/cancelled)', async () => {
    prisma.rental.findUnique.mockResolvedValue({
      ...baseRental,
      status: 'RECEIVED',
    });
    await processor.process(job());
    expect(adapter.getStatus).not.toHaveBeenCalled();
  });

  describe('auto-finishing a RECEIVED rental (its own delayed follow-up job)', () => {
    it('finishes a non-LTR RECEIVED rental once its window has elapsed — no manual "Finish" click needed', async () => {
      prisma.rental.findUnique.mockResolvedValue({
        ...baseRental,
        status: 'RECEIVED',
        expiresAt: new Date(Date.now() - 1000),
      });
      await processor.process(job());
      expect(prisma.rental.updateMany).toHaveBeenCalledWith({
        where: { id: 'rental-1', status: 'RECEIVED' },
        data: { status: 'FINISHED' },
      });
      expect(adapter.getStatus).not.toHaveBeenCalled();
    });

    it('leaves a RECEIVED rental alone until its window actually elapses', async () => {
      prisma.rental.findUnique.mockResolvedValue({
        ...baseRental,
        status: 'RECEIVED',
        expiresAt: new Date(Date.now() + 60_000),
      });
      await processor.process(job());
      expect(prisma.rental.updateMany).not.toHaveBeenCalled();
    });

    it('never auto-finishes an LTR rental — it stays RECEIVED/renewing under LtrBillingCron', async () => {
      prisma.rental.findUnique.mockResolvedValue({
        ...baseRental,
        status: 'RECEIVED',
        isLtr: true,
        expiresAt: new Date(Date.now() - 1000),
      });
      await processor.process(job());
      expect(prisma.rental.updateMany).not.toHaveBeenCalled();
    });
  });

  /**
   * 2026-10-08 regression coverage — the actual bug: a non-LTR rental past
   * expiresAt used to be force-EXPIRED here without ever asking the
   * provider again. Confirmed live that the provider (Durian) can still
   * deliver a real code after our own window elapsed — cutting polling off
   * on our own clock meant that code was silently missed (no charge, but
   * the provider may still have billed us for the reservation regardless).
   * Now expiresAt no longer gates polling at all for either rental type —
   * only the provider's own 'received'/'cancelled' resolution does.
   */
  it('keeps polling a non-LTR rental past its expiresAt instead of expiring it — the provider resolves it, not our clock', async () => {
    prisma.rental.findUnique.mockResolvedValue({
      ...baseRental,
      expiresAt: new Date(Date.now() - 1000),
    });
    adapter.getStatus.mockResolvedValue({ status: 'waiting', code: null });
    await processor.process(job());
    expect(prisma.rental.updateMany).not.toHaveBeenCalledWith(
      expect.objectContaining({ data: { status: 'EXPIRED' } }),
    );
    expect(adapter.getStatus).toHaveBeenCalled();
  });

  describe('the ceiling (giving up for good after expiresAt + 30 minutes of nothing but "waiting")', () => {
    it('still just reschedules — within the ceiling, well past the old fixed cutoff', async () => {
      prisma.rental.findUnique.mockResolvedValue({
        ...baseRental,
        expiresAt: new Date(Date.now() - 10 * 60_000), // 10 min past — inside the 30-min grace
      });
      adapter.getStatus.mockResolvedValue({ status: 'waiting', code: null });
      await processor.process(job());
      expect(prisma.rental.updateMany).not.toHaveBeenCalledWith(
        expect.objectContaining({ data: { status: 'EXPIRED' } }),
      );
      expect(adapter.cancel).not.toHaveBeenCalled();
      expect(pollingQueue.add).toHaveBeenCalled();
    });

    it('expires and tells the provider to release the number once the ceiling is actually reached', async () => {
      prisma.rental.findUnique.mockResolvedValue({
        ...baseRental,
        expiresAt: new Date(Date.now() - 31 * 60_000), // 31 min past — past the 30-min grace
      });
      adapter.getStatus.mockResolvedValue({ status: 'waiting', code: null });
      await processor.process(job());
      expect(prisma.rental.updateMany).toHaveBeenCalledWith({
        where: { id: 'rental-1', status: 'WAITING' },
        data: { status: 'EXPIRED' },
      });
      expect(adapter.cancel).toHaveBeenCalledWith('acc-1', 'act-1');
      expect(pollingQueue.add).not.toHaveBeenCalled();
    });

    it('does not call the provider cancel a second time when the ceiling claim is lost to a concurrent resolution', async () => {
      prisma.rental.findUnique.mockResolvedValue({
        ...baseRental,
        expiresAt: new Date(Date.now() - 31 * 60_000),
      });
      adapter.getStatus.mockResolvedValue({ status: 'waiting', code: null });
      prisma.rental.updateMany.mockResolvedValue({ count: 0 });
      await processor.process(job());
      expect(adapter.cancel).not.toHaveBeenCalled();
    });

    it('still honors a code delivered after the ceiling instead of discarding it — the provider resolving beats the backstop', async () => {
      prisma.rental.findUnique.mockResolvedValue({
        ...baseRental,
        expiresAt: new Date(Date.now() - 31 * 60_000),
      });
      adapter.getStatus.mockResolvedValue({
        status: 'received',
        code: '123456',
      });
      await processor.process(job());
      expect(prisma.rental.updateMany).toHaveBeenCalledWith({
        where: { id: 'rental-1', status: 'WAITING' },
        data: { status: 'RECEIVED' },
      });
      expect(adapter.cancel).not.toHaveBeenCalled();
    });
  });

  it('keeps polling an LTR rental past its expiresAt instead of expiring it (LtrBillingCron owns that decision)', async () => {
    prisma.rental.findUnique.mockResolvedValue({
      ...baseRental,
      isLtr: true,
      expiresAt: new Date(Date.now() - 1000),
    });
    adapter.getStatus.mockResolvedValue({ status: 'waiting', code: null });
    await processor.process(job());
    expect(prisma.rental.update).not.toHaveBeenCalled();
    expect(adapter.getStatus).toHaveBeenCalled();
  });

  it('re-queues (does not throw/drop the job) when the provider status check itself fails', async () => {
    prisma.rental.findUnique.mockResolvedValue(baseRental);
    adapter.getStatus.mockRejectedValue(new Error('provider timeout'));

    await expect(processor.process(job())).resolves.toBeUndefined();
    expect(pollingQueue.add).toHaveBeenCalledWith(
      'poll',
      { rentalId: 'rental-1' },
      expect.objectContaining({ delay: expect.any(Number) }),
    );
    expect(prisma.rental.update).not.toHaveBeenCalled();
  });

  describe('code received (non-LTR)', () => {
    it('skips the code/charge entirely when a concurrent poll execution already claimed this rental (lost the race)', async () => {
      prisma.rental.findUnique.mockResolvedValue(baseRental);
      adapter.getStatus.mockResolvedValue({
        status: 'received',
        code: '777777',
      });
      prisma.rental.updateMany.mockResolvedValue({ count: 0 }); // another execution already flipped WAITING -> RECEIVED

      await processor.process(job());

      expect(prisma.smsCode.create).not.toHaveBeenCalled();
      expect(prisma.outboxEvent.create).not.toHaveBeenCalled();
      expect(prisma.user.updateMany).not.toHaveBeenCalled();
      expect(prisma.transaction.create).not.toHaveBeenCalled();
    });

    it('drops a NUL from the SMS before saving it — Postgres rejects one, which used to lose the code', async () => {
      prisma.rental.findUnique.mockResolvedValue(baseRental);
      adapter.getStatus.mockResolvedValue({
        status: 'received',
        code: 'FB-43305',
        fullText:
          'FB-43305 is your Facebook confirmation code \n\0m.facebook.com #43305',
      });

      await processor.process(job());

      expect(prisma.smsCode.create).toHaveBeenCalledWith({
        data: {
          rentalId: 'rental-1',
          code: 'FB-43305',
          fullText:
            'FB-43305 is your Facebook confirmation code \nm.facebook.com #43305',
        },
      });
    });

    it('creates the SMS code, marks RECEIVED, debits the balance, and ledgers a RENTAL_CHARGE transaction', async () => {
      prisma.rental.findUnique.mockResolvedValue(baseRental);
      adapter.getStatus.mockResolvedValue({
        status: 'received',
        code: '123456',
        fullText: 'Your code is 123456',
      });

      await processor.process(job());

      expect(prisma.smsCode.create).toHaveBeenCalledWith({
        data: {
          rentalId: 'rental-1',
          code: '123456',
          fullText: 'Your code is 123456',
        },
      });
      expect(prisma.rental.updateMany).toHaveBeenCalledWith({
        where: { id: 'rental-1', status: 'WAITING' },
        data: { status: 'RECEIVED' },
      });
      expect(prisma.user.updateMany).toHaveBeenCalledWith({
        where: { id: 'user-1', balanceCents: { gte: 50 } },
        data: { balanceCents: { decrement: 50 } },
      });
      expect(prisma.transaction.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            type: 'RENTAL_CHARGE',
            amountCents: -50,
          }),
        }),
      );
      expect(prisma.outboxEvent.create).toHaveBeenCalledWith({
        data: {
          routingKey: 'sms.received',
          payload: expect.objectContaining({
            userId: 'user-1',
            rentalId: 'rental-1',
            code: '123456',
          }),
        },
      });
      // Schedules its own follow-up job, timed to expiresAt, so the rental
      // auto-finishes later without anyone clicking a "Finish" button.
      expect(pollingQueue.add).toHaveBeenCalledWith(
        'poll',
        { rentalId: 'rental-1' },
        expect.objectContaining({ delay: expect.any(Number) }),
      );
    });

    it('does not schedule a follow-up job when a concurrent execution already claimed this rental', async () => {
      prisma.rental.findUnique.mockResolvedValue(baseRental);
      adapter.getStatus.mockResolvedValue({
        status: 'received',
        code: '888888',
      });
      prisma.rental.updateMany.mockResolvedValue({ count: 0 });

      await processor.process(job());

      expect(pollingQueue.add).not.toHaveBeenCalled();
    });

    it('still delivers the code even when the balance-debit loses a concurrency race (no charge, code still shown)', async () => {
      prisma.rental.findUnique.mockResolvedValue(baseRental);
      adapter.getStatus.mockResolvedValue({
        status: 'received',
        code: '654321',
      });
      prisma.user.updateMany.mockResolvedValue({ count: 0 }); // lost the race — balance was already insufficient

      await processor.process(job());

      expect(prisma.smsCode.create).toHaveBeenCalled(); // code is shown regardless
      expect(prisma.rental.updateMany).toHaveBeenCalledWith({
        where: { id: 'rental-1', status: 'WAITING' },
        data: { status: 'RECEIVED' },
      });
      expect(prisma.transaction.create).not.toHaveBeenCalled(); // but never charged
    });

    it('credits the referrer their commission when the charged user was referred', async () => {
      prisma.rental.findUnique.mockResolvedValue(baseRental);
      adapter.getStatus.mockResolvedValue({
        status: 'received',
        code: '111111',
      });
      prisma.user.findUniqueOrThrow.mockResolvedValue({
        id: 'user-1',
        balanceCents: 950,
        referredById: 'referrer-1',
      });
      prisma.referral.findUnique.mockResolvedValue({
        id: 'ref-1',
        referrerId: 'referrer-1',
        createdAt: new Date(), // well within the 40-day attribution window
        totalEarnedCents: 0,
      });

      await processor.process(job());

      // 5% of 50 cents = 2.5, rounded to 3
      expect(prisma.transaction.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            userId: 'referrer-1',
            type: 'REFERRAL_COMMISSION',
            amountCents: 3,
          }),
        }),
      );
    });

    it('still delivers the code and the charge even when crediting the referral commission fails', async () => {
      prisma.rental.findUnique.mockResolvedValue(baseRental);
      adapter.getStatus.mockResolvedValue({
        status: 'received',
        code: '222222',
      });
      prisma.user.findUniqueOrThrow.mockResolvedValue({
        id: 'user-1',
        balanceCents: 950,
        referredById: 'referrer-1',
      });
      prisma.referral.findUnique.mockResolvedValue({
        id: 'ref-1',
        referrerId: 'referrer-1',
        createdAt: new Date(),
        totalEarnedCents: 0,
      });
      // applyReferralCommission's own tx.user.update (crediting the
      // referrer) throws — this must not escape and roll back the
      // transaction that already recorded the code and the charge above.
      prisma.user.update.mockRejectedValue(new Error('referrer update failed'));

      await processor.process(job());

      expect(prisma.smsCode.create).toHaveBeenCalled();
      expect(prisma.rental.updateMany).toHaveBeenCalledWith({
        where: { id: 'rental-1', status: 'WAITING' },
        data: { status: 'RECEIVED' },
      });
      expect(prisma.transaction.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            userId: 'user-1',
            type: 'RENTAL_CHARGE',
          }),
        }),
      );
    });
  });

  describe('LTR code received', () => {
    it('records the code but never charges or debits, and re-polls at the slower LTR cadence', async () => {
      prisma.rental.findUnique.mockResolvedValue({
        ...baseRental,
        isLtr: true,
      });
      adapter.getStatus.mockResolvedValue({
        status: 'received',
        code: '999999',
      });

      await processor.process(job());

      expect(prisma.smsCode.createMany).toHaveBeenCalledWith({
        data: [{ rentalId: 'rental-1', code: '999999', fullText: undefined }],
        skipDuplicates: true,
      });
      expect(prisma.user.updateMany).not.toHaveBeenCalled();
      expect(prisma.transaction.create).not.toHaveBeenCalled();
      expect(prisma.outboxEvent.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({ routingKey: 'sms.received' }),
        }),
      );
      const [, , opts] = pollingQueue.add.mock.calls[0];
      expect(opts).toMatchObject({ delay: 5 * 60_000 });
      // ADR-005 regression coverage — found live, not by this mocked
      // suite: a deterministic jobId here would collide with itself (this
      // re-enqueue runs from inside the CURRENTLY-EXECUTING job's own
      // process(), before BullMQ necessarily finishes marking that job
      // completed+removed) and get silently swallowed as "already
      // scheduled," permanently killing the polling chain after one
      // cycle. Only the one initial enqueue that races two independent
      // writers (RentalsService's fast path vs. the outbox dispatcher)
      // may use one.
      expect(opts.jobId).toBeUndefined();
    });

    /**
     * ADR-005 regression coverage — the actual bug: an LTR rental polls the
     * same provider activation for days, and (unlike the non-LTR branch's
     * status-claim guard) nothing previously stopped a provider that
     * re-reports an already-delivered code from producing a duplicate
     * SmsCode row on every subsequent poll. SmsCode's new
     * @@unique([rentalId, code]) plus createMany({ skipDuplicates: true })
     * closes this — insertedCount === 0 means this exact code was already
     * recorded, so the outbox notification must not fire a second time
     * either, while polling itself continues uninterrupted.
     */
    it('does not write a duplicate outbox notification when the provider echoes an already-recorded code', async () => {
      prisma.rental.findUnique.mockResolvedValue({
        ...baseRental,
        isLtr: true,
      });
      adapter.getStatus.mockResolvedValue({
        status: 'received',
        code: '999999',
      });
      prisma.smsCode.createMany.mockResolvedValue({ count: 0 }); // skipped as a duplicate

      await processor.process(job());

      expect(prisma.smsCode.createMany).toHaveBeenCalled();
      expect(prisma.outboxEvent.create).not.toHaveBeenCalled();
      // Still keeps polling at the LTR cadence regardless — a duplicate
      // code isn't an error, just nothing new to report.
      expect(pollingQueue.add).toHaveBeenCalledWith(
        'poll',
        { rentalId: 'rental-1' },
        expect.objectContaining({ delay: 5 * 60_000 }),
      );
    });
  });

  it('marks the rental CANCELLED when the provider reports it cancelled', async () => {
    prisma.rental.findUnique.mockResolvedValue(baseRental);
    adapter.getStatus.mockResolvedValue({ status: 'cancelled', code: null });

    await processor.process(job());

    expect(prisma.rental.updateMany).toHaveBeenCalledWith({
      where: { id: 'rental-1', status: 'WAITING' },
      data: { status: 'CANCELLED' },
    });
    expect(prisma.user.updateMany).not.toHaveBeenCalled();
  });

  /**
   * ADR-008 regression coverage — the actual bug: this write used to be an
   * unconditional prisma.rental.update(). An overlapping execution could
   * have already claimed RECEIVED (code arrived, charged) while this one's
   * provider status check was still in flight — an unconditional write
   * would silently overwrite that back to CANCELLED, hiding a real charge.
   */
  it('does not throw when the CANCELLED claim is lost (another execution already claimed RECEIVED)', async () => {
    prisma.rental.findUnique.mockResolvedValue(baseRental);
    adapter.getStatus.mockResolvedValue({ status: 'cancelled', code: null });
    prisma.rental.updateMany.mockResolvedValue({ count: 0 });

    await expect(processor.process(job())).resolves.toBeUndefined();
    expect(prisma.rental.updateMany).toHaveBeenCalledWith({
      where: { id: 'rental-1', status: 'WAITING' },
      data: { status: 'CANCELLED' },
    });
  });

  it('re-queues at the provider-specific interval when still waiting', async () => {
    prisma.rental.findUnique.mockResolvedValue(baseRental);
    adapter.getStatus.mockResolvedValue({ status: 'waiting', code: null });
    adapter.pollIntervalMs = 15_000; // e.g. Tell A Bot's stricter minimum

    await processor.process(job());

    expect(pollingQueue.add).toHaveBeenCalledWith(
      'poll',
      { rentalId: 'rental-1' },
      expect.objectContaining({ delay: 15_000 }),
    );
  });
});
