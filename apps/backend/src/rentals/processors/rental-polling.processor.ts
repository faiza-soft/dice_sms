import { InjectQueue, Processor, WorkerHost } from '@nestjs/bullmq';
import { Logger } from '@nestjs/common';
import { Job, Queue } from 'bullmq';
import { PrismaService } from '../../prisma/prisma.service';
import { ProviderRouterService } from '../../provider/provider-router.service';
import { RENTAL_POLLING_QUEUE } from '../../queue/queue.module';
import { applyReferralCommission } from '../referral-commission';

const POLL_INTERVAL_MS = 3_000;
// LTR numbers stay assigned for days, so polling them every 3s like a
// short rental would be ~28,800 provider calls/day for nothing — daily
// billing for LTR is handled separately by LtrBillingCron, not here.
// Exported so rentals.service.ts can schedule an LTR rental's very first
// poll on the same slower cadence.
export const LTR_POLL_INTERVAL_MS = 5 * 60_000;

// Non-LTR polling no longer stops at the rental's own expiresAt (see the
// 2026-10-08 fix below — the provider can still resolve a rental after
// that point), but it can't run forever either: this is the backstop for a
// provider that just never reports a terminal status at all. Measured from
// expiresAt, not rental creation, so it's a grace period layered on top of
// whatever window the service already promises the customer, not a
// separate clock. 30 minutes chosen as generous relative to the few
// minutes of real-world lateness actually observed (Discord/Facebook,
// 2026-10-08) without being unbounded.
const CEILING_GRACE_MS = 30 * 60_000;

function withoutNul(text: string): string {
  return text.replaceAll('\0', '');
}

interface PollJobData {
  rentalId: string;
}

/**
 * Background half of the rental lifecycle: polls the active provider every
 * ~3 seconds per rental (matching DaisySMS's documented polling cadence,
 * see docs/REQUIREMENTS.md §2) until a code arrives, the rental expires, or
 * it's cancelled out from under this job. The client-facing GET endpoint
 * never talks to the provider directly — it only ever reads what this
 * worker has already written to Postgres.
 *
 * `concurrency: 20` — without it, BullMQ defaults a Worker to 1, meaning
 * every active rental's ~3s poll serializes onto a single slot: each job is
 * mostly waiting on a provider HTTP call, so with more than a handful of
 * WAITING rentals at once the queue backs up and the real wait for a code
 * grows well past 3s. This job is I/O-bound (one provider call, a couple of
 * Postgres round-trips), not CPU-bound, so running many concurrently is
 * safe — 20 is a starting point, not a measured ceiling.
 */
@Processor(RENTAL_POLLING_QUEUE, { concurrency: 20 })
export class RentalPollingProcessor extends WorkerHost {
  private readonly logger = new Logger(RentalPollingProcessor.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly providerRouter: ProviderRouterService,
    @InjectQueue(RENTAL_POLLING_QUEUE) private readonly pollingQueue: Queue,
  ) {
    super();
  }

  async process(job: Job<PollJobData>): Promise<void> {
    const rental = await this.prisma.rental.findUnique({
      where: { id: job.data.rentalId },
      include: { service: true, providerAccount: true },
    });

    if (!rental) return;

    if (rental.status !== 'WAITING') {
      // A short rental's own delayed follow-up job (scheduled right after
      // its code arrived, below) lands here once the rental's original
      // window elapses — closing it out automatically is the only
      // remaining lifecycle step, so nobody has to click a "Finish" button
      // just to get a RECEIVED rental off the active list (competitor
      // providers don't expose one either — see the finish() docstring).
      if (
        rental.status === 'RECEIVED' &&
        !rental.isLtr &&
        rental.expiresAt.getTime() <= Date.now()
      ) {
        await this.prisma.rental.updateMany({
          where: { id: rental.id, status: 'RECEIVED' },
          data: { status: 'FINISHED' },
        });
      }
      return; // cancelled, already resolved, or deleted — stop polling
    }

    // Deliberately NOT auto-expiring a non-LTR rental off its own
    // expiresAt clock anymore (previously did, same as LTR's own
    // cron-owned lapse below) — confirmed live (2026-10-08): the provider
    // (Durian) can still deliver a real code *after* our old fixed window
    // had already elapsed, and its own getMsg endpoint keeps reporting
    // "waiting" for a while past that point too, only later resolving to
    // its own terminal failure (code 405) on its own schedule — not ours.
    // Cutting polling off on our own clock meant a genuinely-delivered code
    // could be missed entirely: the customer never saw it (no record, no
    // charge — "no code, no charge" held), but the provider may still have
    // billed us for the reservation regardless, a pure loss with nothing to
    // show for it. Now: keep polling until the provider itself reports
    // 'received' (code delivered — charge below) or 'cancelled' (the
    // provider's own terminal failure — no charge, handled below) — the
    // provider's own resolution drives this, not an independent timer.
    // expiresAt still exists and is still shown to the customer as the
    // rental's nominal window; it just no longer unilaterally cuts off the
    // backend's own polling.
    //
    // No hard safety ceiling yet if a provider never resolves either way —
    // deliberately deferred (not a forgotten edge case) per explicit
    // instruction to ship the "keep checking indefinitely" behavior now
    // and revisit a ceiling later.

    // Must be the provider that actually fulfilled this rental (see
    // ProviderRouterService docstring) — resolving this never itself makes a
    // network call, so it isn't part of the retry/backoff below.
    const adapter = this.providerRouter.getByProviderName(
      rental.providerAccount.providerName,
    );

    let result: Awaited<ReturnType<typeof adapter.getStatus>>;
    try {
      result = await adapter.getStatus(
        rental.providerAccountId,
        rental.providerActivationId,
      );
      // Facebook's SMS can carry a NUL before its "#12345" line (seen live
      // 2026-12-21). Postgres refuses to store one in text, so the save threw
      // on every retry and the rental stayed WAITING with its code lost.
      result = {
        ...result,
        code: result.code && withoutNul(result.code),
        fullText: result.fullText && withoutNul(result.fullText),
      };
    } catch (err) {
      // No retry/backoff policy previously existed here (docs C-15) — a
      // single transient provider error would throw out of process(),
      // BullMQ would drop the job (removeOnFail: true, default attempts: 1),
      // and the rental would silently stop being polled until it just timed
      // out via expiresAt on a check that would now never run. Treating a
      // failed status check the same as "still waiting" — just try again
      // next cycle — means expiresAt (already checked above, every cycle)
      // remains the only ceiling, without needing a separate retry counter.
      this.logger.warn(
        `Provider status check failed for rental ${rental.id}, retrying next cycle: ${err instanceof Error ? err.message : String(err)}`,
      );
      // No jobId here (ADR-005 correction) — see the note on the
      // "still waiting" re-enqueue below for why reusing one across a
      // job's own self-scheduled next cycle is actively wrong, not just
      // unnecessary.
      await this.pollingQueue.add(
        'poll',
        { rentalId: rental.id },
        {
          delay: adapter.pollIntervalMs ?? POLL_INTERVAL_MS,
          removeOnComplete: true,
          removeOnFail: true,
        },
      );
      return;
    }

    if (result.status === 'received' && result.code) {
      if (rental.isLtr) {
        // Long-term numbers stay assigned for repeat use — a code arriving
        // doesn't close the rental out or charge anything (LTR is billed
        // daily by LtrBillingCron, not per code); just record it and keep
        // polling at the slower LTR cadence.
        await this.prisma.$transaction(async (tx) => {
          // DB-level idempotency (ADR-005): createMany + skipDuplicates
          // against SmsCode's new @@unique([rentalId, code]) instead of a
          // plain create() — an LTR rental keeps polling the same provider
          // activation for days, and a provider that echoes an
          // already-recorded code on a later poll (rather than reporting
          // "waiting" until a genuinely new one arrives) no longer produces
          // a duplicate row. insertedCount === 0 means this exact code was
          // already recorded for this rental — skip the outbox notification
          // too, so a downstream "SMS received" alert doesn't fire twice
          // for the same code.
          const { count: insertedCount } = await tx.smsCode.createMany({
            data: [
              {
                rentalId: rental.id,
                code: result.code!,
                fullText: result.fullText,
              },
            ],
            skipDuplicates: true,
          });
          if (insertedCount === 0) return;
          // Outbox (docs/CODE_REVIEW.md L-6): written in the same
          // transaction as the code so a RabbitMQ outage never loses the
          // event — OutboxDispatcherCron publishes it and stamps
          // publishedAt once the broker actually takes it.
          await tx.outboxEvent.create({
            data: {
              routingKey: 'sms.received',
              payload: {
                userId: rental.userId,
                rentalId: rental.id,
                service: rental.service.name,
                code: result.code!,
              },
            },
          });
        });
        await this.pollingQueue.add(
          'poll',
          { rentalId: rental.id },
          {
            delay: LTR_POLL_INTERVAL_MS,
            removeOnComplete: true,
            removeOnFail: true,
          },
        );
        return;
      }

      const claimedCount = await this.prisma.$transaction(async (tx) => {
        // Claimed first, before the code/charge below exist at all — without
        // this, two overlapping executions of this same poll job (a BullMQ
        // stall/retry while the original worker is still running past its
        // lock-renew window) would both see status still WAITING and both
        // create a SmsCode + charge + referral commission for the same
        // arrived code. Same conditional-updateMany claim idiom as the
        // balance debit below and LtrBillingCron's expiresAt claim.
        const claimed = await tx.rental.updateMany({
          where: { id: rental.id, status: 'WAITING' },
          data: { status: 'RECEIVED' },
        });
        if (claimed.count === 0) {
          this.logger.warn(
            `Rental ${rental.id} was already claimed by a concurrent poll execution — skipping duplicate code/charge`,
          );
          return 0;
        }

        // The code has genuinely arrived — it's shown to the user regardless
        // of what happens with billing below. "No code, no charge" is a
        // promise about charging, not about withholding a code that exists.
        await tx.smsCode.create({
          data: {
            rentalId: rental.id,
            code: result.code!,
            fullText: result.fullText,
          },
        });
        // Outbox (docs/CODE_REVIEW.md L-6): written in the same transaction
        // as the code and the charge below so a RabbitMQ outage never loses
        // the event — OutboxDispatcherCron publishes it and stamps
        // publishedAt once the broker actually takes it.
        await tx.outboxEvent.create({
          data: {
            routingKey: 'sms.received',
            payload: {
              userId: rental.userId,
              rentalId: rental.id,
              service: rental.service.name,
              code: result.code!,
            },
          },
        });

        // Conditional on the WHERE clause so a concurrent charge (another
        // rental resolving for this user at the same instant) can't push
        // the balance negative. On the rare loss of that race, the code
        // still stands — the charge is simply skipped rather than the
        // rental being left in an inconsistent state.
        const debited = await tx.user.updateMany({
          where: { id: rental.userId, balanceCents: { gte: rental.costCents } },
          data: { balanceCents: { decrement: rental.costCents } },
        });

        if (debited.count === 0) {
          this.logger.warn(
            `Skipped RENTAL_CHARGE for rental ${rental.id} (user ${rental.userId}) — ` +
              'balance was insufficient at charge time, likely a concurrent-rental race. Code was still delivered.',
          );
          return claimed.count;
        }

        const user = await tx.user.findUniqueOrThrow({
          where: { id: rental.userId },
        });
        await tx.transaction.create({
          data: {
            userId: rental.userId,
            type: 'RENTAL_CHARGE',
            amountCents: -rental.costCents,
            balanceAfterCents: user.balanceCents,
            rentalId: rental.id,
            meta: { rentalId: rental.id, service: rental.service.name },
          },
        });

        try {
          await applyReferralCommission(
            tx,
            user,
            rental.id,
            rental.costCents,
            this.logger,
          );
        } catch (err) {
          // Must not escape and roll back the transaction — the code and
          // the charge above already stand, same guarantee the
          // debited.count === 0 branch above protects for the charge
          // itself. A referrer-side failure here shouldn't undo either.
          this.logger.error(
            `Referral commission crediting failed for rental ${rental.id} — the SMS code and charge still stand: ${err instanceof Error ? err.message : String(err)}`,
          );
        }

        return claimed.count;
      });

      if (claimedCount > 0) {
        // Nothing else polls this rental now that it's RECEIVED — schedule
        // exactly one more job, timed to its own expiresAt, whose only job
        // is the auto-finish check in the early-return above. Lost-race
        // executions (claimedCount === 0) skip this: the execution that
        // actually won the claim already scheduled it.
        await this.pollingQueue.add(
          'poll',
          { rentalId: rental.id },
          {
            delay: Math.max(0, rental.expiresAt.getTime() - Date.now()),
            removeOnComplete: true,
            removeOnFail: true,
          },
        );
      }

      return;
    }

    if (result.status === 'cancelled') {
      // ADR-008: same claim-guard reasoning as the EXPIRED write above — an
      // overlapping execution could have already claimed RECEIVED (code
      // arrived, charged) while this one's provider status check was still
      // in flight. An unconditional write here would overwrite that back to
      // CANCELLED, hiding a real charge and taking it out of
      // admin-payments.service.ts's refundRental() refundable set (which
      // only refunds RECEIVED or LTR+WAITING).
      await this.prisma.rental.updateMany({
        where: { id: rental.id, status: 'WAITING' },
        data: { status: 'CANCELLED' },
      });
      return;
    }

    // Still 'waiting', and the provider has now had expiresAt + a generous
    // CEILING_GRACE_MS to resolve it one way or another and simply hasn't
    // — give up for good. LTR is exempt: its expiry/renewal decision stays
    // entirely owned by LtrBillingCron, same as every other expiresAt
    // check in this function.
    if (
      !rental.isLtr &&
      rental.expiresAt.getTime() + CEILING_GRACE_MS <= Date.now()
    ) {
      const claimed = await this.prisma.rental.updateMany({
        where: { id: rental.id, status: 'WAITING' },
        data: { status: 'EXPIRED' },
      });
      if (claimed.count > 0) {
        // Only when WE actually won the claim — if another execution
        // already moved this rental off WAITING (received/cancelled by the
        // provider in the meantime), that execution's own path already
        // handled the provider side; calling cancel() again here would be
        // redundant at best and could interfere with an already-resolved
        // activation at worst. adapter.cancel() never throws (every
        // adapter wraps its own provider call in try/catch — confirmed for
        // all four), so no extra try/catch is needed around this call.
        await adapter.cancel(
          rental.providerAccountId,
          rental.providerActivationId,
        );
      }
      return;
    }

    // Still waiting, within the ceiling — check again
    // after this provider's own minimum interval (defaults to ~3 seconds;
    // some providers, e.g. Tell A Bot, require a longer minimum — see
    // adapter.pollIntervalMs). LTR rentals use their own, much slower
    // cadence regardless.
    //
    // Deliberately NO jobId here (a real bug found live, not by the mocked
    // unit suite, and corrected — ADR-005): this call runs from inside the
    // CURRENTLY-EXECUTING job's own process(), re-scheduling the NEXT poll
    // cycle before BullMQ has necessarily finished marking the current job
    // completed+removed. If this reused the same deterministic
    // `poll_${rentalId}` id every cycle, BullMQ's own dedup (a jobId whose
    // Redis key still exists is treated as "already scheduled," not
    // re-added — see addDelayedJob-6.lua) could silently swallow this
    // re-enqueue as a duplicate of the job that's still finishing, killing
    // the entire polling chain after one cycle with no error anywhere. A
    // deterministic jobId only belongs on the ONE initial enqueue that
    // legitimately races two independent writers (RentalsService's
    // fast path vs. OutboxDispatcherCron) for the SAME first job — every
    // self-rescheduling call like this one needs a fresh, BullMQ-generated
    // id every time, exactly like before ADR-005.
    await this.pollingQueue.add(
      'poll',
      { rentalId: rental.id },
      {
        delay: rental.isLtr
          ? LTR_POLL_INTERVAL_MS
          : (adapter.pollIntervalMs ?? POLL_INTERVAL_MS),
        removeOnComplete: true,
        removeOnFail: true,
      },
    );
  }
}
