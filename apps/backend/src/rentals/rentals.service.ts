import { BadRequestException, Injectable, Logger, NotFoundException } from '@nestjs/common';
import { InjectQueue } from '@nestjs/bullmq';
import { Queue } from 'bullmq';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { ProviderRouterService } from '../provider/provider-router.service';
import type { ProviderAdapter } from '../provider/interfaces/provider-adapter.interface';
import { RENTAL_POLLING_QUEUE } from '../queue/queue.module';
import { CreateRentalDto } from './dto/create-rental.dto';
import { ListQueryDto, paginate } from '../common/dto/list-query.dto';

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

  /** Real pagination for the History page (docs C-09: previously no way to page further back than the fixed 50-row cap). */
  async findHistoryForUser(userId: string, { page = 1, limit = 20, search = '' }: ListQueryDto) {
    const where: Prisma.RentalWhereInput = {
      userId,
      ...(search ? { service: { name: { contains: search, mode: 'insensitive' } } } : {}),
    };

    const [rentals, total] = await Promise.all([
      this.prisma.rental.findMany({
        where,
        include: { service: true, smsCodes: true },
        orderBy: { createdAt: 'desc' },
        skip: (page - 1) * limit,
        take: limit,
      }),
      this.prisma.rental.count({ where }),
    ]);

    return paginate(rentals.map((r) => this.toDto(r)), total, page, limit);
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

  private toDto(rental: {
    id: string;
    phoneNumber: string;
    costCents: number;
    status: string;
    expiresAt: Date;
    createdAt: Date;
    service: { name: string };
    smsCodes: { code: string }[];
  }) {
    return {
      id: rental.id,
      serviceName: rental.service.name,
      phoneNumber: rental.phoneNumber,
      code: rental.smsCodes.at(-1)?.code ?? null,
      status: rental.status,
      costCents: rental.costCents,
      expiresAt: rental.expiresAt,
      createdAt: rental.createdAt,
    };
  }
}
