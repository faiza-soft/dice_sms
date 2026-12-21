import { Injectable } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { ListQueryDto, paginate } from '../common/dto/list-query.dto';
import {
  ProviderRouterService,
  ProviderCandidate,
} from '../provider/provider-router.service';
import { sellPriceCents } from '../admin/service-pricing.service';
import { visibleProviderCodes } from '../provider/provider-codes';
import { pickFamilyPrimary } from './family';

// Real rentals that actually produced a code — the same "success" definition
// DashboardStats already uses client-side (r.code !== null), just computed
// here across every user's rentals for a given service instead of one
// user's own.
const SUCCESS_STATUSES: Prisma.RentalWhereInput['status'] = {
  in: ['RECEIVED', 'FINISHED'],
};

// How many of the catalog's most-rented services get the "Popular" badge —
// a plain top-N by real volume, not a percentage or magic threshold that
// would behave oddly on a young, low-volume catalog.
const POPULAR_COUNT = 10;

@Injectable()
export class ServicesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly providerRouter: ProviderRouterService,
  ) {}

  /**
   * SiteSetting.defaultRentMinutes, not each row's own Service.rentMinutes —
   * RentalsService now computes every non-LTR rental's real expiresAt from
   * this same global setting (applied uniformly across every service), so
   * every read path below shows that real figure instead of the possibly-
   * stale per-service column.
   */
  private async getDefaultRentMinutes() {
    const settings = await this.prisma.siteSetting.upsert({
      where: { id: 'singleton' },
      update: {},
      create: { id: 'singleton' },
    });
    return settings.defaultRentMinutes;
  }

  async findAllActive() {
    const [services, rentMinutes] = await Promise.all([
      this.prisma.service.findMany({
        where: { isActive: true },
        orderBy: [
          { displayOrder: { sort: 'asc', nulls: 'last' } },
          { name: 'asc' },
        ],
        // Defense-in-depth ceiling, sized above the real catalog (~3,100
        // active services) so the pricing page and legacy API get every
        // service. Revisit with server-side search/pagination if the
        // catalog grows past this.
        take: 5000,
      }),
      this.getDefaultRentMinutes(),
    ]);
    const collapsed = await this.attachRealOptionCounts(
      this.collapseFamilies(services),
    );
    return collapsed.map((s) => ({
      code: s.code,
      name: s.name,
      category: s.category,
      priceCents: s.basePriceCents,
      ltrDailyPriceCents: s.ltrDailyPriceCents,
      multipleSms: s.multipleSms,
      rentMinutes,
      iconUrl: s.iconUrl,
      displayOrder: s.displayOrder,
      variants: s.variants,
      priceOptionCount: s.priceOptionCount,
    }));
  }

  /**
   * Collapses Service.familyKey-grouped rows down to one per family — see
   * that field's own doc comment for why grouping is admin-curated rather
   * than inferred here. The primary (code === familyKey) represents the
   * whole group; every member's own price is attached as `variants` (sorted
   * cheapest-first) so the caller can offer a choice instead of just
   * picking one silently. `variants` is only ever set when a group actually
   * has more than one member — a lone/standalone row (familyKey null, or a
   * family whose only other members got filtered out of this particular
   * query, e.g. by search) carries none, so callers can branch on
   * `variants` being present rather than always checking length separately.
   * If a group's designated primary isn't in this result set (filtered out,
   * renamed, or deactivated), pickFamilyPrimary() chooses a stand-in instead
   * of the whole family silently vanishing from the catalog. Each family
   * keeps the position of its first member, so the caller's order survives.
   */
  private collapseFamilies<
    T extends {
      id: string;
      code: string;
      name: string;
      familyKey: string | null;
      basePriceCents: number;
      ltrDailyPriceCents: number | null;
    },
  >(
    rows: T[],
  ): (T & {
    variants?: { code: string; name: string; priceCents: number }[];
    /** Internal only — every member's own id, for attachRealOptionCounts' lookup; stripped before any response leaves this file. */
    memberIds?: string[];
  })[] {
    const byKey = new Map<string, T[]>();
    const groups: T[][] = [];
    for (const row of rows) {
      const existing = row.familyKey ? byKey.get(row.familyKey) : undefined;
      if (existing) {
        existing.push(row);
        continue;
      }
      const group = [row];
      groups.push(group);
      if (row.familyKey) byKey.set(row.familyKey, group);
    }

    return groups.map((members) => {
      if (members.length === 1) return members[0];
      const sorted = [...members].sort(
        (a, b) => a.basePriceCents - b.basePriceCents,
      );
      const primary = pickFamilyPrimary(members);
      return {
        ...primary,
        // Real per-member price (cheapest-derived, same as the single
        // price every service already has) — drives PricingPageGrid's own
        // "From $X" (the true minimum already, since each member's own
        // basePriceCents is already its own cheapest-provider price).
        // Only the *count* of real price options can exceed this list's
        // length (a member with 2+ active providers) — see
        // attachRealOptionCounts, which adds that separately rather than
        // ever resizing this array (that would corrupt the price data
        // callers read off it).
        variants: sorted.map((m) => ({
          code: m.code,
          name: m.name,
          priceCents: m.basePriceCents,
        })),
        memberIds: members.map((m) => m.id),
      };
    });
  }

  /**
   * Attaches the real number of (member, active, unhidden provider) price
   * options to every family-grouped item — the same thing GET
   * /services/:code/price-options would actually list, which can exceed
   * the family's own member count whenever any member carries more than
   * one active provider (e.g. Facebook's own Tellabot mapping adds a 4th
   * option on top of its 3 family members). PricingPageGrid's "{n}
   * options" badge reads this instead of variants.length so it doesn't
   * undercount. Strips the internal `memberIds` scaffolding
   * collapseFamilies attached before the response leaves this file.
   */
  private async attachRealOptionCounts<
    T extends { variants?: unknown[]; memberIds?: string[] },
  >(
    items: T[],
  ): Promise<(Omit<T, 'memberIds'> & { priceOptionCount?: number })[]> {
    const withFamily = items.filter(
      (i): i is T & { memberIds: string[] } => !!i.memberIds,
    );
    if (withFamily.length === 0) {
      return items.map(({ memberIds: _drop, ...rest }) => rest);
    }

    const allMemberIds = withFamily.flatMap((i) => i.memberIds);
    const candidates = await this.providerRouter
      .getAvailable()
      .catch(() => [] as ProviderCandidate[]);
    const mappings =
      candidates.length > 0
        ? await this.prisma.providerServiceMap.findMany({
            where: {
              serviceId: { in: allMemberIds },
              providerAccountId: { in: candidates.map((c) => c.account.id) },
              hiddenFromCustomers: false,
            },
            select: {
              serviceId: true,
              providerAccountId: true,
              providerCostCents: true,
              customPriceCents: true,
            },
          })
        : [];
    const optionsByServiceId = new Map<string, string[]>();
    for (const m of mappings) {
      const option = `${m.providerAccountId}:${sellPriceCents(m)}`;
      const options = optionsByServiceId.get(m.serviceId);
      if (options) options.push(option);
      else optionsByServiceId.set(m.serviceId, [option]);
    }

    return items.map(({ memberIds, ...rest }) => {
      if (!memberIds) return rest;
      // Distinct (provider, price) pairs — the same rows getFamilyPriceOptions
      // lists, which shows a provider's identically-priced listings once.
      const realCount = new Set(
        memberIds.flatMap((id) => optionsByServiceId.get(id) ?? []),
      ).size;
      // A family whose every mapping is currently inactive/hidden still has
      // its member rows on the catalog, even if none are live-priced now.
      const memberCount = rest.variants?.length ?? 0;
      return { ...rest, priceOptionCount: realCount || memberCount };
    });
  }

  /**
   * Single-service lookup by its exact code — findBrowse()'s `search` only
   * does a NAME substring match, so it can't reliably resolve a service
   * from its code alone. Needed for RentNumberModal's `?service=<code>`
   * deep-link preselect: now that the modal lazy-loads pages from
   * findBrowse() instead of being handed the whole catalog up front, that
   * one deep-linked service may well not be on the first page it loads.
   * Resolves to null (never throws) for an unknown/inactive code — the
   * modal degrades to "nothing preselected" rather than erroring, the same
   * tolerance every other lookup here (getCountryOptions, getStockByService)
   * already has for a service/provider that doesn't resolve.
   */
  async findByCode(code: string) {
    const s = await this.prisma.service.findFirst({
      where: { code, isActive: true },
    });
    if (!s) return null;

    return {
      code: s.code,
      name: s.name,
      priceCents: s.basePriceCents,
      ltrDailyPriceCents: s.ltrDailyPriceCents,
      rentMinutes: await this.getDefaultRentMinutes(),
    };
  }

  /**
   * Real stock, summed across every currently-active provider whose
   * adapter supports a live catalog query (today: only Tell A Bot, and
   * only once it has a real, active ProviderAccount row — neither is true
   * yet, so this resolves to an empty map and every card simply omits the
   * stock line, which is the honest state). Never invented when a provider
   * doesn't support this or a service has no mapping to one that does.
   */
  private async getStockByService(
    serviceIds: string[],
  ): Promise<Record<string, { shortTerm: number; longTerm: number }>> {
    const candidates = await this.providerRouter
      .getAvailable()
      .catch(() => [] as ProviderCandidate[]);
    const catalogCapable = candidates.filter(
      (c) => typeof c.adapter.getServiceCatalog === 'function',
    );
    if (catalogCapable.length === 0 || serviceIds.length === 0) return {};

    const [catalogs, maps] = await Promise.all([
      Promise.all(
        catalogCapable.map(async (c) => {
          try {
            return {
              accountId: c.account.id,
              entries: await c.adapter.getServiceCatalog!(c.account.id),
            };
          } catch {
            // One provider's catalog call failing shouldn't take stock
            // display down for every other provider or the whole page.
            return { accountId: c.account.id, entries: [] };
          }
        }),
      ),
      this.prisma.providerServiceMap.findMany({
        where: {
          serviceId: { in: serviceIds },
          providerAccountId: { in: catalogCapable.map((c) => c.account.id) },
        },
      }),
    ]);

    const catalogByAccount = new Map(
      catalogs.map((c) => [c.accountId, c.entries]),
    );
    const stock: Record<string, { shortTerm: number; longTerm: number }> = {};
    for (const map of maps) {
      const entry = catalogByAccount
        .get(map.providerAccountId)
        ?.find((e) => e.providerServiceCode === map.providerServiceCode);
      if (!entry) continue;
      const current = stock[map.serviceId] ?? { shortTerm: 0, longTerm: 0 };
      current.shortTerm += entry.shortTermAvailable;
      current.longTerm += entry.longTermAvailable ?? 0;
      stock[map.serviceId] = current;
    }
    return stock;
  }

  /**
   * Real country options for one service, from whichever active,
   * mapped-to-this-service provider (in the same priority order
   * RentalsService.reserveNumber() would try them) has a live getCountryList()
   * — the exact same "try the next candidate, never invent" shape as
   * reserveNumber()'s own failover loop, just read-only. Resolves to []
   * (no country choice shown) rather than a guess when nothing qualifies —
   * true today for every service, since neither country-capable provider
   * (SMS-Man, Durian RCS) has real credentials configured in this
   * environment yet.
   */
  async getCountryOptions(serviceCode: string) {
    const service = await this.prisma.service.findUnique({
      where: { code: serviceCode },
    });
    if (!service || !service.isActive) return [];

    const candidates = await this.providerRouter
      .getAvailable()
      .catch(() => [] as ProviderCandidate[]);

    // Batched, not one findUnique per candidate in the loop — same shape
    // as the already-fixed reserveNumber() N+1 (rentals.service.ts).
    const mappings =
      candidates.length > 0
        ? await this.prisma.providerServiceMap.findMany({
            where: {
              serviceId: service.id,
              providerAccountId: { in: candidates.map((c) => c.account.id) },
            },
          })
        : [];
    const mappingByAccountId = new Map(
      mappings.map((m) => [m.providerAccountId, m]),
    );

    for (const candidate of candidates) {
      if (typeof candidate.adapter.getCountryList !== 'function') continue;
      const mapping = mappingByAccountId.get(candidate.account.id);
      if (!mapping) continue;

      try {
        return await candidate.adapter.getCountryList(
          candidate.account.id,
          mapping.providerServiceCode,
        );
      } catch {
        // This provider's country list failed — same as a stock-lookup
        // failure above, try the next candidate rather than failing the
        // whole request.
        continue;
      }
    }
    return [];
  }

  /**
   * One row per active, non-hidden provider mapping across this service's
   * *entire family* (every Service sharing its familyKey — see that
   * field's own schema comment — or just this one service if it isn't in a
   * family) — powers the area-code rent flow (RentNumberModal):
   *  - No state selected: every row is shown as a plain, unlabelled price
   *    (no service name, no provider name — see this method's own history:
   *    both were deliberately dropped from the customer-facing list). The
   *    customer picks one directly, pinning BOTH its serviceCode and its
   *    providerAccountId (CreateRentalDto), no auto-failover to a
   *    different row.
   *  - A state selected: the frontend filters this same list down to rows
   *    with supportsAreaCode=true that belong to the *primary* family
   *    member specifically (not just any sibling) and submits that row's
   *    providerAccountId together with areaCode — same pinned path, just
   *    pre-filtered to the one provider that can actually honour an area
   *    code for the service customers actually searched for.
   * Price per row is computed the same way the single price normally is —
   * sellPriceCents() — just per mapping instead of
   * only for the cheapest one. Resolves to [] for an unknown code or a
   * family no active, unhidden provider mapping carries at all.
   */
  async getFamilyPriceOptions(serviceCode: string, viewerId?: string) {
    const service = await this.prisma.service.findUnique({
      where: { code: serviceCode },
    });
    if (!service || !service.isActive) return [];

    const members = service.familyKey
      ? await this.prisma.service.findMany({
          where: { familyKey: service.familyKey, isActive: true },
          select: { id: true, code: true },
        })
      : [{ id: service.id, code: service.code }];

    const candidates = await this.providerRouter
      .getAvailable()
      .catch(() => [] as ProviderCandidate[]);
    if (candidates.length === 0) return [];
    const candidateByAccountId = new Map(
      candidates.map((c) => [c.account.id, c]),
    );

    const mappings = await this.prisma.providerServiceMap.findMany({
      where: {
        serviceId: { in: members.map((m) => m.id) },
        providerAccountId: { in: candidates.map((c) => c.account.id) },
        hiddenFromCustomers: false,
      },
    });
    const codeByServiceId = new Map(members.map((m) => [m.id, m.code]));
    const providerCodes = await visibleProviderCodes(this.prisma, viewerId);

    // Real per-(service, provider) success rate — same "success" definition
    // and same "null, not a fabricated number, below a real sample" rule as
    // findBrowse()'s own successRatePercent, just grouped one level finer
    // (by providerAccountId too) since two rows for the same service can
    // now sit side by side in one price list.
    const groupWhere = { serviceId: { in: members.map((m) => m.id) } };
    const [totalGrouped, successGrouped] = await Promise.all([
      this.prisma.rental.groupBy({
        by: ['serviceId', 'providerAccountId'],
        where: groupWhere,
        _count: { _all: true },
      }),
      this.prisma.rental.groupBy({
        by: ['serviceId', 'providerAccountId'],
        where: { ...groupWhere, status: SUCCESS_STATUSES },
        _count: { _all: true },
      }),
    ]);
    const rentalKey = (serviceId: string, providerAccountId: string) =>
      `${serviceId}:${providerAccountId}`;
    const totalByKey = new Map(
      totalGrouped.map((g) => [
        rentalKey(g.serviceId, g.providerAccountId),
        g._count._all,
      ]),
    );
    const successByKey = new Map(
      successGrouped.map((g) => [
        rentalKey(g.serviceId, g.providerAccountId),
        g._count._all,
      ]),
    );

    return (
      mappings
        .map((m) => {
          const candidate = candidateByAccountId.get(m.providerAccountId);
          const memberCode = codeByServiceId.get(m.serviceId);
          if (!candidate || !memberCode) return null;
          const key = rentalKey(m.serviceId, m.providerAccountId);
          const total = totalByKey.get(key) ?? 0;
          const success = successByKey.get(key) ?? 0;
          return {
            serviceCode: memberCode,
            providerAccountId: m.providerAccountId,
            priceCents: sellPriceCents(m),
            // Null (not 0) when the provider has never reported a real stock
            // figure — same "never invent" contract as getStockByService.
            stockCount: m.stockCount,
            supportsAreaCode: !!candidate.adapter.supportsAreaCode,
            ...(providerCodes && {
              providerCode: providerCodes.get(m.providerAccountId) ?? null,
            }),
            // Null (not a fabricated number) when this exact pair has no
            // rental history yet — a young catalog's honest default.
            successRatePercent:
              total > 0 ? Math.round((success / total) * 100) : null,
          };
        })
        .filter((row): row is NonNullable<typeof row> => row !== null)
        .sort(
          (a, b) =>
            a.priceCents - b.priceCents ||
            (b.stockCount ?? 0) - (a.stockCount ?? 0),
        )
        // A provider can list one brand several times at the same price
        // (Durian's Facebook). Two identical buttons say nothing to a customer,
        // so only the one with the most stock is offered.
        .filter(
          (row, i, rows) =>
            rows.findIndex(
              (r) =>
                r.providerAccountId === row.providerAccountId &&
                r.priceCents === row.priceCents,
            ) === i,
        )
    );
  }

  /**
   * The Services page's real, paginated, stats-enriched view — kept
   * separate from findAllActive() above (which several other pages fetch
   * expecting the full flat array with no pagination) rather than changing
   * that response shape and risking breaking them.
   *
   * successRatePercent and popular are both computed from real Rental rows
   * (every user's, not just the caller's) — never invented. On a catalog
   * this young, most services will show `successRatePercent: null` (no
   * rentals yet) rather than a fabricated number.
   */
  async findBrowse({
    page = 1,
    limit = 20,
    search = '',
    type = '',
  }: ListQueryDto) {
    const isLtrFilter =
      type === 'long' ? true : type === 'short' ? false : undefined;
    // Trimmed so a copy-pasted search with stray leading/trailing
    // whitespace still matches instead of silently returning nothing.
    const trimmedSearch = (search ?? '').trim();
    const where: Prisma.ServiceWhereInput = {
      isActive: true,
      ...(trimmedSearch
        ? { name: { contains: trimmedSearch, mode: 'insensitive' } }
        : {}),
      ...(isLtrFilter === true ? { ltrDailyPriceCents: { not: null } } : {}),
    };

    const [services, rentMinutes] = await Promise.all([
      this.prisma.service.findMany({
        where,
        orderBy: [
          { displayOrder: { sort: 'asc', nulls: 'last' } },
          { name: 'asc' },
        ],
      }),
      this.getDefaultRentMinutes(),
    ]);

    // Collapsed over the whole result before cutting out this page — paging
    // the raw rows split families across pages, showing one brand twice.
    // Also collapsed before computing this page's own stats/stock, so those are
    // only ever fetched for the rows actually shown as cards — a grouped-
    // away variant's own rental history is deliberately not merged in
    // (see collapseFamilies' own comment); same reasoning as everywhere
    // else here that chooses "approximate, honestly labelled" over
    // fabricating a merged figure.
    const families = this.collapseFamilies(services);
    const total = families.length;
    const collapsed = families.slice((page - 1) * limit, page * limit);
    const serviceIds = collapsed.map((s) => s.id);

    // Global (whole-catalog, not just this page) ranking, so "Popular"
    // means the same thing on every page rather than being relative to
    // whichever dozen services happen to be showing.
    const [totalGrouped, successGrouped, globalVolume] = await Promise.all([
      this.prisma.rental.groupBy({
        by: ['serviceId'],
        where: { serviceId: { in: serviceIds } },
        _count: { _all: true },
      }),
      this.prisma.rental.groupBy({
        by: ['serviceId'],
        where: { serviceId: { in: serviceIds }, status: SUCCESS_STATUSES },
        _count: { _all: true },
      }),
      this.prisma.rental.groupBy({
        by: ['serviceId'],
        _count: { _all: true },
        orderBy: { _count: { serviceId: 'desc' } },
        take: POPULAR_COUNT,
      }),
    ]);

    const totalByService = Object.fromEntries(
      totalGrouped.map((g) => [g.serviceId, g._count._all]),
    );
    const successByService = Object.fromEntries(
      successGrouped.map((g) => [g.serviceId, g._count._all]),
    );
    const popularServiceIds = new Set(globalVolume.map((g) => g.serviceId));
    const stockByService = await this.getStockByService(serviceIds);
    const withCounts = await this.attachRealOptionCounts(collapsed);

    const items = withCounts.map((s) => {
      const totalRentals = totalByService[s.id] ?? 0;
      const successCount = successByService[s.id] ?? 0;
      const stock = stockByService[s.id];
      return {
        code: s.code,
        name: s.name,
        category: s.category,
        priceCents: s.basePriceCents,
        ltrDailyPriceCents: s.ltrDailyPriceCents,
        multipleSms: s.multipleSms,
        rentMinutes,
        iconUrl: s.iconUrl,
        variants: s.variants,
        priceOptionCount: s.priceOptionCount,
        totalRentals,
        successRatePercent:
          totalRentals > 0
            ? Math.round((successCount / totalRentals) * 100)
            : null,
        popular: popularServiceIds.has(s.id),
        // Real, provider-reported, approximate — null (not 0) when no
        // active catalog-capable provider covers this service, so the
        // frontend can tell "no data" apart from "actually zero left".
        availableStock:
          isLtrFilter === true
            ? (stock?.longTerm ?? null)
            : (stock?.shortTerm ?? null),
      };
    });

    return paginate(items, total, page, limit);
  }
}
