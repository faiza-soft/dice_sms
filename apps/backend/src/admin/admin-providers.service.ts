import {
  BadRequestException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { AdminAuditService } from './admin-audit.service';
import { ListQueryDto, paginate } from '../common/dto/list-query.dto';
import { ProviderRouterService } from '../provider/provider-router.service';
import type { ProviderCatalogEntry } from '../provider/interfaces/provider-adapter.interface';
import {
  encryptSecret,
  resolveCredentialsEncryptionKey,
} from '../common/crypto/secret-cipher';
import { CreateProviderDto } from './dto/create-provider.dto';
import { UpdateProviderDto } from './dto/update-provider.dto';
import { ProviderCostSyncService } from './provider-cost-sync.service';
import { invalidateProviderCredentialsCache } from '../provider/adapters/base-http-provider.adapter';

/**
 * Sample data for the admin "Add Service" catalog picker, used only while a
 * catalog-capable provider (currently just Tell A Bot) has no real
 * credentials configured yet — see getCatalog() below. Deliberately never
 * read by anything customer-facing (the public Services page's stock
 * display calls adapter.getServiceCatalog() directly, not this).
 */
const DEMO_CATALOG_BY_PROVIDER: Record<string, ProviderCatalogEntry[]> = {
  tellabot: [
    {
      providerServiceCode: 'whatsapp',
      shortTermAvailable: 500,
      longTermAvailable: 50,
      wholesaleCostCents: 45,
    },
    {
      providerServiceCode: 'telegram',
      shortTermAvailable: 320,
      longTermAvailable: 30,
      wholesaleCostCents: 30,
    },
    {
      providerServiceCode: 'google',
      shortTermAvailable: 800,
      wholesaleCostCents: 25,
    },
    {
      providerServiceCode: 'discord',
      shortTermAvailable: 150,
      wholesaleCostCents: 35,
    },
    {
      providerServiceCode: 'facebook',
      shortTermAvailable: 260,
      wholesaleCostCents: 40,
    },
  ],
  // No longTermAvailable — the real adapter never reports one for
  // Getatext (getServiceCatalog() is out-of-scope for LTR, see
  // getatext.adapter.ts's docstring), so the demo shape matches.
  getatext: [
    {
      providerServiceCode: 'whatsapp',
      shortTermAvailable: 1200,
      wholesaleCostCents: 55,
    },
    {
      providerServiceCode: 'telegram',
      shortTermAvailable: 980,
      wholesaleCostCents: 45,
    },
    {
      providerServiceCode: 'google',
      shortTermAvailable: 1500,
      wholesaleCostCents: 30,
    },
    {
      providerServiceCode: 'discord',
      shortTermAvailable: 400,
      wholesaleCostCents: 38,
    },
    {
      providerServiceCode: 'instagram',
      shortTermAvailable: 650,
      wholesaleCostCents: 42,
    },
  ],
};

/**
 * Which credential field(s) each coded adapter actually reads (matches each
 * adapter's own resolveCredentials()/resolveToken()/resolveApiKey() call —
 * see provider/adapters/*.ts) — mirrors CREDENTIAL_FIELDS in
 * AdminProvidersClient.tsx, which drives the same set for the create form's
 * inputs. Used by create() below to require them: leaving a real provider's
 * account without its credential(s) would create a row that can never
 * actually be activated, only silently sit there until someone remembers to
 * fill it in via Edit — better to ask for it up front.
 */
const REQUIRED_CREDENTIAL_FIELDS: Record<string, ('apiKey' | 'apiUsername')[]> =
  {
    mock: [],
    'sms-man': ['apiKey'],
    tellabot: ['apiUsername', 'apiKey'],
    getatext: ['apiKey'],
    'durian-rcs': ['apiUsername', 'apiKey'],
  };

@Injectable()
export class AdminProvidersService {
  private readonly logger = new Logger(AdminProvidersService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly config: ConfigService,
    private readonly audit: AdminAuditService,
    private readonly providerRouter: ProviderRouterService,
    private readonly providerCostSync: ProviderCostSyncService,
  ) {}

  // apiKeyEncrypted IS selected here (unlike before) so hasCredentials can
  // be computed — but toResponseShape() below always strips the raw
  // ciphertext back out before anything reaches the controller/response.
  // apiUsernameEncrypted never needs selecting: apiKeyEncrypted alone is
  // enough to know whether *a* credential is configured (Tell A Bot never
  // has one without the other — see create()/update()).
  private readonly rawSelect = {
    id: true,
    providerName: true,
    label: true,
    shortCode: true,
    liveBalanceCents: true,
    isActive: true,
    healthStatus: true,
    createdAt: true,
    apiKeyEncrypted: true,
  } as const;

  private toResponseShape(row: {
    id: string;
    providerName: string;
    label: string | null;
    shortCode: string | null;
    liveBalanceCents: number;
    isActive: boolean;
    healthStatus: string;
    createdAt: Date;
    apiKeyEncrypted: string | null;
  }) {
    return {
      id: row.id,
      providerName: row.providerName,
      label: row.label,
      shortCode: row.shortCode,
      liveBalanceCents: row.liveBalanceCents,
      isActive: row.isActive,
      healthStatus: row.healthStatus,
      createdAt: row.createdAt,
      hasCredentials: row.apiKeyEncrypted !== null,
    };
  }

  async findAll({
    page = 1,
    limit = 20,
    search = '',
    status = '',
  }: ListQueryDto) {
    // Trimmed so a copy-pasted search with stray leading/trailing
    // whitespace still matches instead of silently returning nothing.
    const trimmedSearch = (search ?? '').trim();
    const baseWhere: Prisma.ProviderAccountWhereInput = trimmedSearch
      ? {
          OR: [
            { providerName: { contains: trimmedSearch, mode: 'insensitive' } },
            { label: { contains: trimmedSearch, mode: 'insensitive' } },
          ],
        }
      : {};
    const where: Prisma.ProviderAccountWhereInput = {
      ...baseWhere,
      ...(status === 'active'
        ? { isActive: true }
        : status === 'inactive'
          ? { isActive: false }
          : {}),
    };

    const [items, total, grouped] = await Promise.all([
      this.prisma.providerAccount.findMany({
        where,
        orderBy: { createdAt: 'desc' },
        select: this.rawSelect,
        skip: (page - 1) * limit,
        take: limit,
      }),
      this.prisma.providerAccount.count({ where }),
      this.prisma.providerAccount.groupBy({
        by: ['isActive'],
        where: baseWhere,
        _count: { _all: true },
      }),
    ]);

    const active = grouped.find((g) => g.isActive)?._count._all ?? 0;
    const inactive = grouped.find((g) => !g.isActive)?._count._all ?? 0;
    const statusCounts = { all: active + inactive, active, inactive };

    return {
      ...paginate(
        items.map((i) => this.toResponseShape(i)),
        total,
        page,
        limit,
      ),
      statusCounts,
    };
  }

  /**
   * Every coded adapter (mock/sms-man/tellabot/getatext/durian-rcs) — always
   * the full list now. providerName is no longer @unique (an admin can add
   * several accounts for the same one, e.g. two Tell A Bot resellers), so
   * there's no "already taken" concept left to filter out here.
   */
  getAvailableProviderNames(): string[] {
    return this.providerRouter.getKnownProviderNames();
  }

  /**
   * Onboards a new account for one of the coded adapters — providerName can
   * repeat (multiple accounts per provider are allowed, see the
   * ProviderAccount schema comment); `label` is the required, primary way
   * to tell two same-provider rows apart. apiKey/apiUsername are required
   * too, whenever the chosen provider actually needs them (see
   * REQUIRED_CREDENTIAL_FIELDS above — mock needs neither) — a real
   * provider's account with no credential could never be activated anyway,
   * only sit there until someone remembers to fill it in via Edit, so this
   * asks for it up front instead. Either way it's encrypted before it ever
   * reaches the database (see common/crypto/secret-cipher.ts). Still starts
   * inactive regardless: the admin should verify it actually works (e.g.
   * via the Add Service catalog picker) before it can take live traffic,
   * not have it silently start routing rentals the moment it's created.
   */
  async create(adminId: string, dto: CreateProviderDto) {
    const known = this.providerRouter.getKnownProviderNames();
    if (!known.includes(dto.providerName)) {
      throw new BadRequestException(
        `"${dto.providerName}" isn't a supported provider — must be one of: ${known.join(', ')}`,
      );
    }

    const requiredFields = REQUIRED_CREDENTIAL_FIELDS[dto.providerName] ?? [];
    const missingFields = requiredFields.filter((field) => !dto[field]);
    if (missingFields.length > 0) {
      throw new BadRequestException(
        `${dto.providerName} requires: ${missingFields.join(', ')}`,
      );
    }

    const encryptionKey =
      dto.apiKey || dto.apiUsername
        ? resolveCredentialsEncryptionKey(this.config)
        : null;

    const provider = await this.prisma.providerAccount.create({
      data: {
        providerName: dto.providerName,
        label: dto.label,
        apiKeyEncrypted: dto.apiKey
          ? encryptSecret(dto.apiKey, encryptionKey!)
          : null,
        apiUsernameEncrypted: dto.apiUsername
          ? encryptSecret(dto.apiUsername, encryptionKey!)
          : null,
        isActive: false,
      },
      select: this.rawSelect,
    });
    await this.audit.log(adminId, 'provider.create', provider.id, {
      providerName: provider.providerName,
      label: provider.label,
      credentialsProvided: Boolean(dto.apiKey || dto.apiUsername),
    });
    return this.toResponseShape(provider);
  }

  /**
   * The table's Active/Deactivate toggle, plus the Edit modal's credential
   * fields — one partial update covering whichever the caller actually
   * sends. apiKey/apiUsername are write-only and optional: omitted (or
   * blank) leaves the existing stored credential untouched, so editing
   * just isActive (or just one of the two credential fields) never wipes
   * the other. Never logs the actual credential value in the audit trail —
   * only whether it changed. providerName/healthStatus/liveBalanceCents
   * still aren't accepted here: providerName is an identity key tied to a
   * specific coded adapter, and the other two are never real (see
   * create()'s docstring).
   */
  async update(adminId: string, providerId: string, dto: UpdateProviderDto) {
    const data: Prisma.ProviderAccountUpdateInput = {};
    if (dto.isActive !== undefined) data.isActive = dto.isActive;
    if (dto.label !== undefined) data.label = dto.label || null;
    if (dto.shortCode !== undefined) {
      data.shortCode = dto.shortCode.trim() || null;
    }
    if (dto.apiKey) {
      data.apiKeyEncrypted = encryptSecret(
        dto.apiKey,
        resolveCredentialsEncryptionKey(this.config),
      );
    }
    if (dto.apiUsername) {
      data.apiUsernameEncrypted = encryptSecret(
        dto.apiUsername,
        resolveCredentialsEncryptionKey(this.config),
      );
    }
    // Bounds credential-cache staleness to immediate instead of the cache's
    // own 5-minute TTL — see resolveProviderCredentials' own comment.
    if (dto.apiKey || dto.apiUsername) {
      invalidateProviderCredentialsCache(providerId);
    }

    const provider = await this.prisma.providerAccount.update({
      where: { id: providerId },
      data,
      select: this.rawSelect,
    });
    await this.audit.log(adminId, 'provider.update', providerId, {
      ...(dto.isActive !== undefined && { isActive: dto.isActive }),
      ...(dto.label !== undefined && { label: dto.label || null }),
      ...(dto.shortCode !== undefined && { shortCode: provider.shortCode }),
      ...(dto.apiKey && { apiKeyChanged: true }),
      ...(dto.apiUsername && { apiUsernameChanged: true }),
    });
    if (dto.isActive !== undefined) {
      // Close the "provider went inactive but its services still looked
      // rentable" gap immediately, rather than waiting on the (currently
      // off) catalog-sync cron — see ProviderCostSyncService's own comment.
      // Best-effort housekeeping on top of the toggle the admin actually
      // asked for, which has already committed above — deliberately NOT
      // awaited: a provider with many mapped services (one is currently
      // in the 700s) re-checks each one with its own sequential DB
      // round-trip, which took long enough to blow past the frontend
      // proxy's 15s timeout and hand the admin a false "Could not reach
      // the server" even though the toggle itself had already succeeded.
      // Logged, never thrown — and this.providerCostSync's own methods
      // never throw by design anyway; this catch is defense in depth.
      this.providerCostSync
        .reevaluateServicesForProvider(providerId)
        .catch((err: Error) => {
          this.logger.error(
            `Failed to re-check services for provider ${providerId} after its Active status changed: ${err.message}`,
          );
        });
    }
    return this.toResponseShape(provider);
  }

  /**
   * A provider with any rental history can't be hard-deleted —
   * Rental.providerAccountId is a required FK with no cascade, by design
   * (deleting a provider should never silently destroy real rental
   * history). Mirrors AdminServicesService.delete()'s identical guard —
   * the Deactivate toggle is the real "stop using this provider"
   * mechanism for one that's ever actually fulfilled a rental; this
   * delete only ever succeeds for a provider nobody has used yet.
   */
  async delete(adminId: string, providerId: string) {
    const provider = await this.prisma.providerAccount.findUnique({
      where: { id: providerId },
    });
    if (!provider) throw new NotFoundException('Provider not found');

    const rentalCount = await this.prisma.rental.count({
      where: { providerAccountId: providerId },
    });
    if (rentalCount > 0) {
      throw new BadRequestException(
        `Can't delete — ${rentalCount} rental${rentalCount === 1 ? '' : 's'} were fulfilled through this provider. Deactivate it instead to stop new rentals.`,
      );
    }

    await this.prisma.$transaction([
      this.prisma.providerServiceMap.deleteMany({
        where: { providerAccountId: providerId },
      }),
      this.prisma.providerAccount.delete({ where: { id: providerId } }),
    ]);
    await this.audit.log(adminId, 'provider.delete', providerId, {
      providerName: provider.providerName,
    });
  }

  /**
   * The only place ProviderAccount.healthStatus is ever written — a fresh
   * row's `unknown` default sits untouched forever otherwise. Real call
   * (adapter.getBalanceCents(), same DB-first/env-fallback credential
   * resolution every adapter already does per-call), not a ping — this is
   * an admin-triggered check, not a background poller, so a call that
   * fails leaves liveBalanceCents at whatever it already was rather than
   * zeroing out a number that's still probably accurate.
   */
  async verifyHealth(adminId: string, providerId: string) {
    const account = await this.prisma.providerAccount.findUnique({
      where: { id: providerId },
    });
    if (!account) throw new NotFoundException('Provider not found');

    const adapter = this.providerRouter.getByProviderName(account.providerName);

    let healthStatus: 'healthy' | 'down';
    let liveBalanceCents = account.liveBalanceCents;
    try {
      liveBalanceCents = await adapter.getBalanceCents(account.id);
      healthStatus = 'healthy';
    } catch {
      healthStatus = 'down';
    }

    const updated = await this.prisma.providerAccount.update({
      where: { id: providerId },
      data: { healthStatus, liveBalanceCents },
      select: this.rawSelect,
    });
    await this.audit.log(adminId, 'provider.verify-health', providerId, {
      healthStatus,
    });
    return this.toResponseShape(updated);
  }

  /**
   * Powers the admin "Add Service" flow's provider-catalog picker: pick a
   * provider first, then a service from its real, live catalog, instead of
   * hand-typing the provider's own service code and wholesale cost. Only
   * providers whose adapter implements getServiceCatalog (currently Tell A
   * Bot) support this — others fall through to manual entry, which the
   * frontend already handles by catching this error.
   *
   * When the provider is catalog-capable but has no real credentials
   * configured yet (adapter.isCatalogLive() === false — checked via either
   * a DB-stored credential or the matching env vars), this returns
   * clearly-flagged sample data instead of attempting/failing a real call —
   * lets the whole Add Service flow be built and demoed now, and switches
   * to real data automatically the moment real credentials are set,
   * without any further changes here.
   *
   * Entries this provider already has a ProviderServiceMap for are dropped
   * before returning — picking one again would always either hit the
   * create()-time code conflict (the frontend derives the new service's
   * code from the catalog entry itself, so re-picking the same entry always
   * produces the same code) or, for a hand-typed code, silently produce a
   * second mapping for a native service that already has one. There's no
   * other place a ProviderServiceMap is created, so every already-mapped
   * entry is always a mistake to show again, never a legitimate re-pick.
   */
  async getCatalog(
    providerId: string,
  ): Promise<{ isDemo: boolean; entries: ProviderCatalogEntry[] }> {
    const account = await this.prisma.providerAccount.findUnique({
      where: { id: providerId },
    });
    if (!account) throw new NotFoundException('Provider not found');

    const adapter = this.providerRouter.getByProviderName(account.providerName);
    if (!adapter.getServiceCatalog) {
      throw new BadRequestException(
        `${account.providerName} doesn't support live catalog browsing — enter service details manually.`,
      );
    }

    if (adapter.isCatalogLive && !(await adapter.isCatalogLive(account.id))) {
      return {
        isDemo: true,
        entries: DEMO_CATALOG_BY_PROVIDER[account.providerName] ?? [],
      };
    }

    const entries = await adapter.getServiceCatalog(account.id);
    const mapped = await this.prisma.providerServiceMap.findMany({
      where: { providerAccountId: account.id },
      select: { providerServiceCode: true },
    });
    const mappedCodes = new Set(mapped.map((m) => m.providerServiceCode));
    return {
      isDemo: false,
      entries: entries.filter((e) => !mappedCodes.has(e.providerServiceCode)),
    };
  }
}
