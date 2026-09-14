import { Prisma } from '@prisma/client';

// 5% of the charge, capped at $1,000 lifetime per referral, only within the
// 40-day attribution window from the referred user's signup — all three
// figures are publicly documented on the /referral marketing page.
const REFERRAL_RATE = 0.05;
const REFERRAL_CAP_CENTS = 100_000; // $1,000
const REFERRAL_ATTRIBUTION_WINDOW_MS = 40 * 24 * 60 * 60 * 1000; // 40 days

/**
 * Credits the referrer their cut of a charge against a referred user,
 * inside the same transaction as the charge itself. Originally inline in
 * RentalPollingProcessor (only path that ever charged a rental); pulled out
 * so LTR's own two charge sites — the upfront day-1 charge on create, and
 * LtrBillingCron's daily renewal — can trigger the exact same commission
 * logic instead of re-deriving it.
 */
export async function applyReferralCommission(
  tx: Prisma.TransactionClient,
  chargedUser: { id: string; referredById: string | null },
  rentalId: string,
  chargeCents: number,
  logger: { log: (message: string) => void },
): Promise<void> {
  if (!chargedUser.referredById) return;

  const referral = await tx.referral.findUnique({
    where: { referredId: chargedUser.id },
  });
  if (!referral) return;

  const withinAttributionWindow =
    Date.now() - referral.createdAt.getTime() <= REFERRAL_ATTRIBUTION_WINDOW_MS;
  if (!withinAttributionWindow) {
    logger.log(
      `Skipped referral commission for rental ${rentalId} — referral ${referral.id} is outside the 40-day attribution window`,
    );
    return;
  }

  const commissionCents = Math.min(
    Math.round(chargeCents * REFERRAL_RATE),
    REFERRAL_CAP_CENTS - referral.totalEarnedCents,
  );
  if (commissionCents <= 0) return;

  // Claimed first, keyed on the exact totalEarnedCents just read above —
  // this rental's LTR-billing renewal and a short-rental code can resolve
  // for the same referred user close enough together that two calls into
  // this function race on the same referral row. Without this, both would
  // compute commissionCents against the same pre-increment total and could
  // jointly push totalEarnedCents past the $1,000 cap. If another
  // concurrent commission changed totalEarnedCents since the read above,
  // this update matches zero rows — skip rather than recompute/retry, same
  // "skip on a lost race" style as the balance-debit checks elsewhere.
  const claimed = await tx.referral.updateMany({
    where: { id: referral.id, totalEarnedCents: referral.totalEarnedCents },
    data: { totalEarnedCents: { increment: commissionCents } },
  });
  if (claimed.count === 0) {
    logger.log(
      `Skipped referral commission for rental ${rentalId} — referral ${referral.id} lost a concurrent-commission race`,
    );
    return;
  }

  const referrer = await tx.user.update({
    where: { id: referral.referrerId },
    data: { balanceCents: { increment: commissionCents } },
  });
  await tx.transaction.create({
    data: {
      userId: referral.referrerId,
      type: 'REFERRAL_COMMISSION',
      amountCents: commissionCents,
      balanceAfterCents: referrer.balanceCents,
      rentalId,
      meta: { rentalId, referredUserId: chargedUser.id },
    },
  });
  await tx.notification.create({
    data: {
      userId: referral.referrerId,
      type: 'REFERRAL_COMMISSION',
      title: 'Referral commission earned',
      body: `You earned $${(commissionCents / 100).toFixed(2)} from a referral's rental.`,
      meta: { rentalId, commissionCents },
    },
  });
}
