import { LtrBillingCron } from './ltr-billing.cron';

/**
 * No spec existed for this cron before — added alongside the fix for a real
 * bug it would have caught: one due rental's transaction throwing used to
 * abort the whole `for` loop, silently skipping every other due rental for
 * that hour. The "one bad rental doesn't block the rest of the batch" case
 * below is the regression test for that.
 */
describe('LtrBillingCron', () => {
  let prisma: any;
  let providerRouter: any;
  let adapter: any;
  let cron: LtrBillingCron;

  function ltrRental(overrides: Record<string, unknown> = {}) {
    return {
      id: 'rental-1',
      userId: 'user-1',
      isLtr: true,
      status: 'WAITING',
      autoRenew: true,
      costCents: 100,
      expiresAt: new Date(Date.now() - 60_000), // already due
      providerActivationId: 'act-1',
      providerAccountId: 'acc-1',
      service: { name: 'Craigslist' },
      providerAccount: { providerName: 'mock' },
      ...overrides,
    };
  }

  beforeEach(() => {
    prisma = {
      rental: {
        findMany: jest.fn().mockResolvedValue([]),
        updateMany: jest.fn().mockResolvedValue({ count: 1 }),
        update: jest.fn(),
        // Matches the default ltrRental()'s autoRenew: true — a test that
        // wants to simulate the value changing since the outer batch fetch
        // overrides this per-test.
        findUniqueOrThrow: jest.fn().mockResolvedValue({ autoRenew: true }),
      },
      user: {
        updateMany: jest.fn().mockResolvedValue({ count: 1 }),
        findUniqueOrThrow: jest
          .fn()
          .mockResolvedValue({ id: 'user-1', balanceCents: 900 }),
      },
      transaction: { create: jest.fn() },
      notification: { create: jest.fn() },
      referral: { findUnique: jest.fn().mockResolvedValue(null) },
      $transaction: jest.fn((cb: (tx: unknown) => Promise<unknown>) =>
        cb(prisma),
      ),
    };
    adapter = { cancel: jest.fn().mockResolvedValue(undefined) };
    providerRouter = { getByProviderName: jest.fn().mockReturnValue(adapter) };

    cron = new LtrBillingCron(prisma, providerRouter);
  });

  it('renews a due, autoRenew rental with sufficient balance', async () => {
    prisma.rental.findMany.mockResolvedValue([ltrRental()]);

    await cron.renewDueRentals();

    expect(prisma.rental.updateMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: 'rental-1', expiresAt: expect.any(Date) },
      }),
    );
    expect(prisma.transaction.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          type: 'RENTAL_CHARGE',
          meta: expect.objectContaining({ ltr: true }),
        }),
      }),
    );
    expect(prisma.rental.update).not.toHaveBeenCalled(); // not expired
  });

  it('expires a rental when autoRenew is off', async () => {
    prisma.rental.findMany.mockResolvedValue([ltrRental({ autoRenew: false })]);
    prisma.rental.findUniqueOrThrow.mockResolvedValue({ autoRenew: false });

    await cron.renewDueRentals();

    expect(prisma.transaction.create).not.toHaveBeenCalled();
    expect(prisma.rental.update).toHaveBeenCalledWith({
      where: { id: 'rental-1' },
      data: { status: 'EXPIRED' },
    });
    expect(adapter.cancel).toHaveBeenCalledWith('acc-1', 'act-1');
  });

  it('re-reads autoRenew fresh inside the transaction instead of trusting the outer batch snapshot — a user turning it off after the hourly fetch is not billed', async () => {
    // The outer snapshot (as fetched by renewDueRentals) still says
    // autoRenew: true, but the user toggled it off before this rental's
    // transaction actually ran this hour.
    prisma.rental.findMany.mockResolvedValue([ltrRental({ autoRenew: true })]);
    prisma.rental.findUniqueOrThrow.mockResolvedValue({ autoRenew: false });

    await cron.renewDueRentals();

    expect(prisma.user.updateMany).not.toHaveBeenCalled(); // never even attempts to charge
    expect(prisma.transaction.create).not.toHaveBeenCalled();
    // The expiresAt claim is reverted back to its original value...
    expect(prisma.rental.update).toHaveBeenCalledWith({
      where: { id: 'rental-1' },
      data: { expiresAt: expect.any(Date) },
    });
    // ...and the rental lapses, same as if autoRenew had been off from the start.
    expect(prisma.rental.update).toHaveBeenCalledWith({
      where: { id: 'rental-1' },
      data: { status: 'EXPIRED' },
    });
  });

  it("one rental's failure doesn't stop the rest of the batch from being processed", async () => {
    const failing = ltrRental({ id: 'rental-fail' });
    const healthy = ltrRental({ id: 'rental-ok' });
    prisma.rental.findMany.mockResolvedValue([failing, healthy]);

    // Simulate the failing rental's transaction throwing partway through
    // (e.g. applyReferralCommission or any other write inside it).
    prisma.$transaction.mockImplementationOnce(() => {
      throw new Error('simulated failure');
    });

    await cron.renewDueRentals();

    // The second, healthy rental still got its claim attempted — proving
    // the loop continued past the first rental's failure instead of
    // aborting the whole run.
    expect(prisma.rental.updateMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: 'rental-ok', expiresAt: expect.any(Date) },
      }),
    );
  });
});
