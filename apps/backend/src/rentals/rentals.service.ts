import { BadRequestException, Injectable, Logger, NotFoundException } from '@nestjs/common';
import { InjectQueue } from '@nestjs/bullmq';
import { Queue } from 'bullmq';
import { Prisma, RentalStatus } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { ProviderRouterService } from '../provider/provider-router.service';
import type { ProviderAdapter } from '../provider/interfaces/provider-adapter.interface';
import { RENTAL_POLLING_QUEUE } from '../queue/queue.module';
import { CreateRentalDto } from './dto/create-rental.dto';
import { ListQueryDto, paginate } from '../common/dto/list-query.dto';
import { isKnownCallingCodePrefix } from './calling-codes';

const POLL_INTERVAL_MS = 3_000;

@Injectable()
export class RentalsService {
  private readonly logger = new Logger(RentalsService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly providerRouter: ProviderRouterService,
    @InjectQueue(RENTAL_POLLING_QUEUE) private readonly pollingQueue: Queue,
  ) {}

  async create(userId: string, dto: CreateRentalDto) {
    const service = await this.prisma.service.findUnique({ where: { code: dto.serviceCode } });
    if (!service || !service.isActive) {
      throw new NotFoundException('Unknown or inactive service');
    }

    if (dto.maxPriceCents !== undefined && service.basePriceCents > dto.maxPriceCents) {
      throw new BadRequestException('MAX_PRICE_EXCEEDED');
    }

    const user = await this.prisma.user.findUniqueOrThrow({ where: { id: userId } });
    if (user.balanceCents < service.basePriceCents) {
      throw new BadRequestException('NOT_ENOUGH_BALANCE');
    }

    // Automatic failover: try each active ProviderAccount in priority
    // order, moving to the next only if the current one's own getNumber()
    // call throws (network error, out of numbers, etc.) — a provider simply
    // not carrying this service is not a failure worth logging, just skip it.
    const candidates = await this.providerRouter.getAvailable();
    let mappingFound = false;
    let rented: Awaited<ReturnType<ProviderAdapter['getNumber']>> | undefined;
    let usedAdapter: ProviderAdapter | undefined;
    let usedProviderAccountId: string | undefined;
    const failures: string[] = [];

    for (const candidate of candidates) {
      const mapping = await this.prisma.providerServiceMap.findUnique({
        where: {
          serviceId_providerAccountId: {
            serviceId: service.id,
            providerAccountId: candidate.account.id,
          },
        },
      });
      if (!mapping) continue;
      mappingFound = true;

      try {
        rented = await candidate.adapter.getNumber({
          providerServiceCode: mapping.providerServiceCode,
          areaCode: dto.areaCode,
          carrier: dto.carrier,
        });
        usedAdapter = candidate.adapter;
        usedProviderAccountId = candidate.account.id;
        break;
      } catch (err) {
        failures.push(`${candidate.adapter.name}: ${err instanceof Error ? err.message : String(err)}`);
        this.logger.warn(`Provider "${candidate.adapter.name}" failed to fulfil a number, trying the next one: ${err}`);
      }
    }

    if (!mappingFound) {
      throw new NotFoundException('Service not available from any active provider');
    }
    if (!rented || !usedAdapter || !usedProviderAccountId) {
      throw new BadRequestException(`NO_NUMBERS_AVAILABLE: every active provider failed (${failures.join('; ')})`);
    }

    const expiresAt =
      rented.expiresInSeconds !== undefined
        ? new Date(Date.now() + rented.expiresInSeconds * 1_000)
        : new Date(Date.now() + service.rentMinutes * 60_000);

    try {
      // The concurrent-rental-limit check below has to run in the same
      // transaction as the insert to actually close the race (two requests
      // reading the same stale count and both passing) — and that means it
      // must happen AFTER the provider call, since getNumber() is a network
      // round-trip that has no business running inside a Serializable
      // transaction. So: reserve the number first, then validate+insert
      // atomically, and release the number back to the provider if the
      // reservation loses.
      const rental = await this.prisma.$transaction(
        async (tx) => {
          const activeCount = await tx.rental.count({ where: { userId, status: 'WAITING' } });
          if (activeCount >= user.rentalLimit) {
            throw new BadRequestException('TOO_MANY_ACTIVE_RENTALS');
          }
          return tx.rental.create({
            data: {
              userId,
              serviceId: service.id,
              providerAccountId: usedProviderAccountId!,
              providerActivationId: rented!.providerActivationId,
              phoneNumber: rented!.phoneNumber,
              costCents: service.basePriceCents,
              areaCode: dto.areaCode,
              carrier: dto.carrier,
              expiresAt,
            },
            include: { service: true, smsCodes: true },
          });
        },
        { isolationLevel: Prisma.TransactionIsolationLevel.Serializable },
      );

      await this.pollingQueue.add(
        'poll',
        { rentalId: rental.id },
        { delay: usedAdapter.pollIntervalMs ?? POLL_INTERVAL_MS, removeOnComplete: true, removeOnFail: true },
      );

      return this.toDto(rental);
    } catch (err) {
      // Either the limit check failed, or Postgres itself aborted the
      // transaction for a serialization conflict (two concurrent creates
      // racing the same count) — either way a real number is already
      // allocated from the provider, so release it before erroring out.
      await usedAdapter.cancel(rented.providerActivationId).catch((cancelErr) => {
        this.logger.warn(
          `Failed to release provider number ${rented!.providerActivationId} after a failed rental create: ${cancelErr}`,
        );
      });

      if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === 'P2034') {
        throw new BadRequestException('TOO_MANY_ACTIVE_RENTALS');
      }
      throw err;
    }
  }

  /**
   * Unchanged contract (flat array, most-recent-50) — this backs the live
   * polling store shared by DashboardStats/ActiveRentalsTable/RecentActivity,
   * which all expect a plain array. Deep history browsing is a different
   * concern with different needs (search, paging further back than 50) —
   * see findHistoryForUser below, which is what the History page actually
   * calls.
   */
  async findAllForUser(userId: string) {
    const rentals = await this.prisma.rental.findMany({
      where: { userId },
      include: { service: true, smsCodes: true },
      orderBy: { createdAt: 'desc' },
      take: 50,
    });
    return rentals.map((r) => this.toDto(r));
  }

  /** Real pagination for the Rentals page (docs C-09: previously no way to page further back than the fixed 50-row cap). */
  async findHistoryForUser(
    userId: string,
    { page = 1, limit = 20, search = '', status = '', country = '' }: ListQueryDto,
  ) {
    // Comma-separated status list backs the Rentals page's tab strip (e.g.
    // "CANCELLED,EXPIRED" for the combined "Failed & Expired" tab); an
    // unrecognized value is dropped rather than passed through to Prisma.
    const ALL_STATUSES = ['WAITING', 'RECEIVED', 'CANCELLED', 'EXPIRED', 'FINISHED'] as const;
    const statuses = status
      .split(',')
      .map((s) => s.trim().toUpperCase())
      .filter((s): s is RentalStatus => (ALL_STATUSES as readonly string[]).includes(s));

    // The Country filter is a calling-code prefix match, not a real stored
    // field — Rental has no country column, so this mirrors the same
    // best-effort phone-prefix guess the table's Country column already
    // shows (see calling-codes.ts / frontend's phoneCountry.ts).
    const countryFilter = isKnownCallingCodePrefix(country) ? country : '';

    // baseWhere excludes status so the per-tab counts below reflect the
    // current search/country filter across every status at once, not just
    // whichever tab happens to be selected.
    const baseWhere: Prisma.RentalWhereInput = {
      userId,
      ...(search ? { service: { name: { contains: search, mode: 'insensitive' } } } : {}),
      ...(countryFilter ? { phoneNumber: { startsWith: countryFilter } } : {}),
    };
    const where: Prisma.RentalWhereInput = {
      ...baseWhere,
      ...(statuses.length > 0 ? { status: { in: statuses } } : {}),
    };

    const [rentals, total, grouped] = await Promise.all([
      this.prisma.rental.findMany({
        where,
        include: { service: true, smsCodes: true },
        orderBy: { createdAt: 'desc' },
        skip: (page - 1) * limit,
        take: limit,
      }),
      this.prisma.rental.count({ where }),
      this.prisma.rental.groupBy({ by: ['status'], where: baseWhere, _count: { _all: true } }),
    ]);

    const countByStatus = Object.fromEntries(grouped.map((g) => [g.status, g._count._all])) as Partial<
      Record<RentalStatus, number>
    >;
    const statusCounts = {
      all: grouped.reduce((sum, g) => sum + g._count._all, 0),
      active: countByStatus.RECEIVED ?? 0,
      waiting: countByStatus.WAITING ?? 0,
      completed: countByStatus.FINISHED ?? 0,
      failed: (countByStatus.CANCELLED ?? 0) + (countByStatus.EXPIRED ?? 0),
    };

    return { ...paginate(rentals.map((r) => this.toDto(r)), total, page, limit), statusCounts };
  }

  async findOne(userId: string, rentalId: string) {
    const rental = await this.prisma.rental.findFirst({
      where: { id: rentalId, userId },
      include: { service: true, smsCodes: true },
    });
    return rental ? this.toDto(rental) : null;
  }

  async cancel(userId: string, rentalId: string) {
    const rental = await this.prisma.rental.findFirst({
      where: { id: rentalId, userId },
      include: { providerAccount: true },
    });
    if (!rental) throw new NotFoundException('Rental not found');
    if (rental.status !== 'WAITING') {
      throw new BadRequestException('ACCESS_READY'); // mirrors sms-activate's "already got the code" error
    }

    // Must be the provider that actually fulfilled this rental, not
    // "whatever is primary right now" — see ProviderRouterService docstring.
    const adapter = this.providerRouter.getByProviderName(rental.providerAccount.providerName);
    await adapter.cancel(rental.providerActivationId);

    await this.prisma.rental.update({
      where: { id: rental.id },
      data: { status: 'CANCELLED' },
    });

    return { success: true };
  }

  /**
   * Manually closes out a rental that already has a code — the RentalStatus
   * enum has carried `FINISHED` since the very first migration (and
   * CHARGED_STATUSES on the frontend already accounted for it), but no code
   * path ever set it until now. Doesn't touch balance/billing — that already
   * happened when the rental reached RECEIVED; this only marks it as
   * acknowledged/closed by the user.
   */
  async finish(userId: string, rentalId: string) {
    const rental = await this.prisma.rental.findFirst({ where: { id: rentalId, userId } });
    if (!rental) throw new NotFoundException('Rental not found');
    if (rental.status !== 'RECEIVED') {
      throw new BadRequestException('Only a rental that has received a code can be finished');
    }

    await this.prisma.rental.update({ where: { id: rental.id }, data: { status: 'FINISHED' } });
    return { success: true };
  }

  private toDto(rental: {
    id: string;
    phoneNumber: string;
    costCents: number;
    status: string;
    expiresAt: Date;
    createdAt: Date;
    service: { name: string };
    smsCodes: { id: string; code: string; fullText: string | null; receivedAt: Date }[];
  }) {
    return {
      id: rental.id,
      serviceName: rental.service.name,
      phoneNumber: rental.phoneNumber,
      code: rental.smsCodes.at(-1)?.code ?? null,
      // Every code received on this rental, oldest first — a rental almost
      // always has 0 or 1 today (nothing currently re-polls after the first
      // code arrives), but the shape supports more without a later change.
      smsCodes: rental.smsCodes.map((c) => ({ code: c.code, fullText: c.fullText, receivedAt: c.receivedAt })),
      status: rental.status,
      costCents: rental.costCents,
      expiresAt: rental.expiresAt,
      createdAt: rental.createdAt,
    };
  }
}
