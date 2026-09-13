import { applyReferralCommission } from './referral-commission';

/**
 * No dedicated spec existed before — this function was only exercised
 * indirectly through RentalPollingProcessor's tests. Added alongside the
 * fix for a real race (docs/AUDIT_FINDINGS_2026-09-13.md #1.2): the
 * lifetime-$1,000-cap check read totalEarnedCents, then wrote the balance
 * credit and the referral increment as two separate unconditional writes —
 * two concurrent charges against the same referred user (e.g. an LTR
 * renewal and a short-rental code resolving close together) could both
 * compute their commission against the same pre-increment total and
 * jointly exceed the cap.
 */
describe('applyReferralCommission', () => {
  let tx: any;
  let logger: { log: jest.Mock };

  const chargedUser = { id: 'user-1', referredById: 'referrer-1' };

  function referral(overrides: Record<string, unknown> = {}) {
    return {
      id: 'ref-1',
      referrerId: 'referrer-1',
      referredId: 'user-1',
      createdAt: new Date(), // well within the 40-day window
      totalEarnedCents: 0,
      ...overrides,
    };
  }

  beforeEach(() => {
    tx = {
      referral: {
        findUnique: jest.fn().mockResolvedValue(referral()),
        updateMany: jest.fn().mockResolvedValue({ count: 1 }),
      },
      user: {
        update: jest
          .fn()
          .mockResolvedValue({ id: 'referrer-1', balanceCents: 1000 }),
      },
      transaction: { create: jest.fn() },
      notification: { create: jest.fn() },
    };
    logger = { log: jest.fn() };
  });

  it('does nothing when the charged user was never referred', async () => {
    await applyReferralCommission(
      tx,
      { id: 'user-1', referredById: null },
      'rental-1',
      1000,
      logger,
    );
    expect(tx.referral.findUnique).not.toHaveBeenCalled();
    expect(tx.user.update).not.toHaveBeenCalled();
  });

  it('does nothing when no Referral row exists for this user', async () => {
    tx.referral.findUnique.mockResolvedValue(null);
    await applyReferralCommission(tx, chargedUser, 'rental-1', 1000, logger);
    expect(tx.user.update).not.toHaveBeenCalled();
  });

  it('skips commission outside the 40-day attribution window', async () => {
    tx.referral.findUnique.mockResolvedValue(
      referral({ createdAt: new Date(Date.now() - 41 * 24 * 60 * 60 * 1000) }),
    );
    await applyReferralCommission(tx, chargedUser, 'rental-1', 1000, logger);
    expect(tx.user.update).not.toHaveBeenCalled();
    expect(tx.referral.updateMany).not.toHaveBeenCalled();
  });

  it('claims the referral row first (keyed on the totalEarnedCents just read), then credits the referrer', async () => {
    tx.referral.findUnique.mockResolvedValue(
      referral({ totalEarnedCents: 200 }),
    );

    await applyReferralCommission(tx, chargedUser, 'rental-1', 1000, logger);

    // 5% of 1000 = 50
    expect(tx.referral.updateMany).toHaveBeenCalledWith({
      where: { id: 'ref-1', totalEarnedCents: 200 },
      data: { totalEarnedCents: { increment: 50 } },
    });
    expect(tx.user.update).toHaveBeenCalledWith({
      where: { id: 'referrer-1' },
      data: { balanceCents: { increment: 50 } },
    });
    expect(tx.transaction.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          userId: 'referrer-1',
          type: 'REFERRAL_COMMISSION',
          amountCents: 50,
        }),
      }),
    );
    expect(tx.notification.create).toHaveBeenCalled();
  });

  it('caps the commission at the remaining headroom under the $1,000 lifetime cap', async () => {
    tx.referral.findUnique.mockResolvedValue(
      referral({ totalEarnedCents: 99_980 }), // only 20c of headroom left
    );

    await applyReferralCommission(tx, chargedUser, 'rental-1', 1000, logger);

    expect(tx.referral.updateMany).toHaveBeenCalledWith({
      where: { id: 'ref-1', totalEarnedCents: 99_980 },
      data: { totalEarnedCents: { increment: 20 } },
    });
  });

  it('credits nothing once the cap is already fully reached', async () => {
    tx.referral.findUnique.mockResolvedValue(
      referral({ totalEarnedCents: 100_000 }),
    );
    await applyReferralCommission(tx, chargedUser, 'rental-1', 1000, logger);
    expect(tx.referral.updateMany).not.toHaveBeenCalled();
    expect(tx.user.update).not.toHaveBeenCalled();
  });

  it('skips crediting the referrer when it loses a concurrent-commission race on the same referral', async () => {
    tx.referral.updateMany.mockResolvedValue({ count: 0 }); // totalEarnedCents changed since the read above

    await applyReferralCommission(tx, chargedUser, 'rental-1', 1000, logger);

    expect(tx.user.update).not.toHaveBeenCalled();
    expect(tx.transaction.create).not.toHaveBeenCalled();
    expect(tx.notification.create).not.toHaveBeenCalled();
    expect(logger.log).toHaveBeenCalledWith(
      expect.stringContaining('lost a concurrent-commission race'),
    );
  });
});
