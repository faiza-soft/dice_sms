import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { CreateServiceDto } from './dto/create-service.dto';
import { ListQueryDto, paginate } from '../common/dto/list-query.dto';
import { UpdateServiceDto } from './dto/update-service.dto';
import { AdminAuditService } from './admin-audit.service';

@Injectable()
export class AdminServicesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AdminAuditService,
  ) {}

  async findAll({
    page = 1,
    limit = 20,
    search = '',
    status = '',
    providerAccountId = '',
  }: ListQueryDto) {
    // Trimmed so a copy-pasted search with stray leading/trailing
    // whitespace still matches instead of silently returning nothing.
    const trimmedSearch = (search ?? '').trim();
    // baseWhere excludes isActive so the tab counts below reflect the
    // current search/provider filter across both states at once, not just
    // the active tab. A service's own name/code rarely carries its
    // provider's name (see the "searching tellabot only finds one service"
    // confusion this filter was added to fix) — providerAccountId is a
    // real relation filter, not more text search.
    const baseWhere: Prisma.ServiceWhereInput = {
      ...(trimmedSearch && {
        OR: [
          { name: { contains: trimmedSearch, mode: 'insensitive' } },
          { code: { contains: trimmedSearch, mode: 'insensitive' } },
        ],
      }),
      ...(providerAccountId && {
        providerMappings: { some: { providerAccountId } },
      }),
    };
    const where: Prisma.ServiceWhereInput = {
      ...baseWhere,
      ...(status === 'active'
        ? { isActive: true }
        : status === 'disabled'
          ? { isActive: false }
          : {}),
    };

    const [items, total, grouped] = await Promise.all([
      this.prisma.service.findMany({
        where,
        include: {
          providerMappings: {
            include: {
              // Never select apiKeyEncrypted here — see admin-providers.service.ts,
              // which was fixed for the same leak (commit db2baa5); this include
              // was the instance that got missed.
              providerAccount: {
                select: {
                  id: true,
                  providerName: true,
                  label: true,
                  liveBalanceCents: true,
                  isActive: true,
                  healthStatus: true,
                  createdAt: true,
                },
              },
            },
          },
        },
        // The Sep-21 bulk import inserted ~985 services in one transaction,
        // all sharing the exact same createdAt millisecond — with no
        // tiebreaker, Postgres falls back to physical row order for those
        // ties, and an UPDATE (e.g. toggling isActive) rewrites a new row
        // version that lands at the end of storage, making the just-toggled
        // service visibly jump to the last page. `name` breaks the tie
        // deterministically so the list order stays stable across edits.
        orderBy: [{ createdAt: 'desc' }, { name: 'asc' }],
        skip: (page - 1) * limit,
        take: limit,
      }),
      this.prisma.service.count({ where }),
      this.prisma.service.groupBy({
        by: ['isActive'],
        where: baseWhere,
        _count: { _all: true },
      }),
    ]);

    const active = grouped.find((g) => g.isActive)?._count._all ?? 0;
    const disabled = grouped.find((g) => !g.isActive)?._count._all ?? 0;
    const statusCounts = { all: active + disabled, active, disabled };

    return { ...paginate(items, total, page, limit), statusCounts };
  }

  /**
   * Maps the new service onto whichever ProviderAccount the admin actually
   * browsed/picked in the "Add Service" catalog picker (dto.providerAccountId)
   * — previously this always mapped to "whichever provider is currently
   * active" regardless of which provider's catalog the admin looked at,
   * which silently mismapped a service to the wrong provider whenever more
   * than one ProviderAccount existed. Falls back to the most-recently-added
   * active provider only when no specific one was picked (the manual-entry
   * path, which never browsed a catalog to pick from in the first place).
   */
  async create(adminId: string, dto: CreateServiceDto) {
    const existing = await this.prisma.service.findUnique({
      where: { code: dto.code },
    });
    if (existing)
      throw new ConflictException('A service with this code already exists');

    // Catches the real recurring mistake this guards against: a provider's
    // own catalog listing the same brand under two different native codes
    // (e.g. Durian's "Facebook" under both "13" and "0013") gets picked
    // twice from the "Add Service" catalog browser, each time creating a
    // brand-new Service row (code is unique per pick, so the check above
    // never catches it) instead of adding a second provider mapping onto
    // the one that already exists — the two then show as visible duplicate
    // cards on the public Pricing page. Name match is case-insensitive and
    // only looks at *active* rows — an admin who disabled an old duplicate
    // and is now deliberately re-adding it under a fresh mapping shouldn't
    // be blocked by its own disabled self. dto.confirmDuplicateName lets a
    // genuinely distinct product past this once the admin has seen the
    // warning (see its own doc comment).
    if (!dto.confirmDuplicateName) {
      const duplicateName = await this.prisma.service.findFirst({
        where: {
          isActive: true,
          name: { equals: dto.name.trim(), mode: 'insensitive' },
        },
        select: { code: true },
      });
      if (duplicateName) {
        throw new ConflictException(
          `An active service named "${dto.name}" already exists (code "${duplicateName.code}"). ` +
            `If this is really the same product, map it to the existing service instead of adding a new one. ` +
            `If it's genuinely a different product, resubmit with confirmDuplicateName to add it anyway.`,
        );
      }
    }

    const provider = dto.providerAccountId
      ? await this.prisma.providerAccount.findUnique({
          where: { id: dto.providerAccountId },
        })
      : await this.prisma.providerAccount.findFirst({
          where: { isActive: true },
          orderBy: { createdAt: 'desc' },
        });
    if (!provider) {
      throw new NotFoundException(
        dto.providerAccountId
          ? 'Selected provider not found'
          : 'No active provider account configured',
      );
    }

    const service = await this.prisma.service.create({
      data: {
        name: dto.name,
        code: dto.code,
        displayOrder: dto.displayOrder ?? null,
        basePriceCents: dto.basePriceCents,
        ltrDailyPriceCents: dto.ltrDailyPriceCents,
        rentMinutes: dto.rentMinutes ?? 20,
        multipleSms: dto.multipleSms ?? false,
        providerMappings: {
          create: {
            providerAccountId: provider.id,
            providerServiceCode: dto.providerServiceCode,
            providerCostCents: dto.providerCostCents,
          },
        },
      },
    });

    await this.audit.log(adminId, 'service.create', service.id, {
      code: service.code,
    });
    return service;
  }

  async update(adminId: string, serviceId: string, dto: UpdateServiceDto) {
    if (dto.code) {
      const existing = await this.prisma.service.findUnique({
        where: { code: dto.code },
      });
      if (existing && existing.id !== serviceId)
        throw new ConflictException('A service with this code already exists');
    }
    const service = await this.prisma.service.update({
      where: { id: serviceId },
      data: dto,
    });
    await this.audit.log(adminId, 'service.update', serviceId, { ...dto });
    return service;
  }

  /**
   * A service with any rental history can't be hard-deleted — Rental.serviceId
   * is a required FK with no cascade, by design (deleting a service should
   * never silently destroy real transaction/rental history). The
   * Active/Disabled toggle is the actual "remove from sale" mechanism for a
   * service that's ever been rented; this delete only ever succeeds for a
   * service nobody has used yet (e.g. one just added by mistake).
   */
  async delete(adminId: string, serviceId: string) {
    const service = await this.prisma.service.findUnique({
      where: { id: serviceId },
    });
    if (!service) throw new NotFoundException('Service not found');

    const rentalCount = await this.prisma.rental.count({
      where: { serviceId },
    });
    if (rentalCount > 0) {
      throw new BadRequestException(
        `Can't delete — ${rentalCount} rental${rentalCount === 1 ? '' : 's'} reference this service. Disable it instead to stop new rentals.`,
      );
    }

    await this.prisma.$transaction([
      this.prisma.providerServiceMap.deleteMany({ where: { serviceId } }),
      this.prisma.service.delete({ where: { id: serviceId } }),
    ]);
    await this.audit.log(adminId, 'service.delete', serviceId, {
      code: service.code,
      name: service.name,
    });
  }

  /**
   * Every service sharing this one's familyKey (see that field's own
   * schema comment), each with its own provider mappings — lets the admin
   * "Edit Service" modal show and manage a whole family's pricing/hidden
   * state from one place instead of opening each sibling's own modal in
   * turn. [] when this service isn't in a family (familyKey null) — never
   * includes the service itself twice (it's one of the "siblings").
   */
  async findFamily(serviceId: string) {
    const service = await this.prisma.service.findUnique({
      where: { id: serviceId },
    });
    if (!service) throw new NotFoundException('Service not found');
    if (!service.familyKey) return [];

    return this.prisma.service.findMany({
      where: { familyKey: service.familyKey },
      include: {
        providerMappings: {
          include: {
            // Same leak guard as findAll() above — never select apiKeyEncrypted here.
            providerAccount: {
              select: { id: true, providerName: true, label: true },
            },
          },
        },
      },
      orderBy: { basePriceCents: 'asc' },
    });
  }

  /**
   * Every distinct family on the catalog, each with its own members — the
   * admin "Families" view's list. Built from two queries (groupBy for the
   * distinct keys, then one findMany for every member) rather than N+1
   * per-family lookups.
   */
  async findAllFamilies() {
    const groups = await this.prisma.service.groupBy({
      by: ['familyKey'],
      where: { familyKey: { not: null } },
      _count: { _all: true },
    });
    const keys = groups.map((g) => g.familyKey as string);
    if (keys.length === 0) return [];

    const members = await this.prisma.service.findMany({
      where: { familyKey: { in: keys } },
      select: {
        id: true,
        code: true,
        name: true,
        basePriceCents: true,
        isActive: true,
        familyKey: true,
      },
      orderBy: { basePriceCents: 'asc' },
    });
    const byKey = new Map<string, typeof members>();
    for (const m of members) {
      const arr = byKey.get(m.familyKey!);
      if (arr) arr.push(m);
      else byKey.set(m.familyKey!, [m]);
    }

    return [...byKey.entries()].map(([familyKey, familyMembers]) => ({
      familyKey,
      primaryName:
        familyMembers.find((m) => m.code === familyKey)?.name ?? null,
      members: familyMembers,
    }));
  }

  /**
   * Bulk-groups every given service under one familyKey — the admin
   * "Create Family" action, replacing the old one-at-a-time workflow
   * (open each sibling's own "Edit Service" modal, hand-type the same
   * familyKey into each). The resulting key is always the primary's own
   * `code` (see Service.familyKey's schema comment for why that's the
   * required shape, not an arbitrary string) — picked from serviceIds via
   * primaryServiceId, never hand-typed, so this can't produce the
   * typo'd/non-existent familyKey the free-text field always could.
   */
  async groupIntoFamily(
    adminId: string,
    dto: { serviceIds: string[]; primaryServiceId: string },
  ) {
    if (!dto.serviceIds.includes(dto.primaryServiceId)) {
      throw new BadRequestException(
        'primaryServiceId must be one of serviceIds',
      );
    }
    const primary = await this.prisma.service.findUnique({
      where: { id: dto.primaryServiceId },
    });
    if (!primary) throw new NotFoundException('Primary service not found');

    const result = await this.prisma.service.updateMany({
      where: { id: { in: dto.serviceIds } },
      data: { familyKey: primary.code },
    });
    await this.audit.log(adminId, 'service.group', primary.code, {
      serviceIds: dto.serviceIds,
      familyKey: primary.code,
    });
    return { familyKey: primary.code, updated: result.count };
  }

  /**
   * Bulk version of groupIntoFamily, run once across the whole catalog
   * instead of one admin-picked group at a time — catches every active,
   * same-name (case-insensitive) group that isn't already fully under one
   * shared familyKey, the exact "visible duplicate Pricing-page card" bug
   * the Facebook fix addressed for one name; a service bulk-activated
   * directly in the database (bypassing the create()-time duplicate-name
   * guard, which only ever runs on *new* rows) can reintroduce it at scale
   * for names that were dormant while inactive. The primary in each group
   * is whichever member has the shortest `code` (ties broken
   * alphabetically) — the same "plain code, no provider-specific suffix"
   * shape admin-picked primaries already have (e.g. "amazon" over
   * "amazon-0004"), without needing a human to pick one for every group.
   *
   * dryRun mirrors ServicePricingService.resyncAllPrices' own contract:
   * same counts and a sample, no writes — see that method's comment for
   * why a bulk mutation like this should be checkable before committing.
   */
  async autoGroupDuplicateActiveNames(
    adminId: string,
    dryRun = false,
  ): Promise<{
    checked: number;
    groupsCreated: number;
    servicesGrouped: number;
    dryRun: boolean;
    sample?: { familyKey: string; memberCodes: string[] }[];
  }> {
    const services = await this.prisma.service.findMany({
      where: { isActive: true },
      select: { id: true, code: true, name: true, familyKey: true },
    });
    const byName = new Map<string, typeof services>();
    for (const s of services) {
      const key = s.name.trim().toLowerCase();
      const arr = byName.get(key);
      if (arr) arr.push(s);
      else byName.set(key, [s]);
    }

    let groupsCreated = 0;
    let servicesGrouped = 0;
    const sample: { familyKey: string; memberCodes: string[] }[] = [];
    for (const members of byName.values()) {
      if (members.length < 2) continue;
      const alreadyGrouped =
        !!members[0].familyKey &&
        members.every((m) => m.familyKey === members[0].familyKey);
      if (alreadyGrouped) continue;

      const sorted = [...members].sort(
        (a, b) => a.code.length - b.code.length || a.code.localeCompare(b.code),
      );
      const primary = sorted[0];

      if (!dryRun) {
        await this.prisma.service.updateMany({
          where: { id: { in: members.map((m) => m.id) } },
          data: { familyKey: primary.code },
        });
      }
      groupsCreated++;
      servicesGrouped += members.length;
      if (sample.length < 50) {
        sample.push({
          familyKey: primary.code,
          memberCodes: sorted.map((m) => m.code),
        });
      }
    }

    if (groupsCreated > 0 && !dryRun) {
      await this.audit.log(adminId, 'service.autoGroup', 'bulk', {
        groupsCreated,
        servicesGrouped,
      });
    }
    return {
      checked: services.length,
      groupsCreated,
      servicesGrouped,
      dryRun,
      ...(dryRun && { sample }),
    };
  }
}
