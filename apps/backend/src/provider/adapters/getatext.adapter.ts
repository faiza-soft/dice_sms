import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import axios, { AxiosInstance } from 'axios';
import { PrismaService } from '../../prisma/prisma.service';
import {
  decryptSecret,
  resolveCredentialsEncryptionKey,
} from '../../common/crypto/secret-cipher';
import {
  ProviderAdapter,
  ProviderCatalogEntry,
  ProviderStatusResult,
  RentNumberParams,
  RentedNumber,
} from '../interfaces/provider-adapter.interface';

/**
 * Getatext adapter (getatext.com) — real US non-VoIP, SIM-based numbers.
 * Reference: getatext.com/api-docs, reviewed directly (no third-party
 * mirror). Two genuinely different, both-documented conventions in play:
 *
 *  - Everything except the catalog uses the modern REST v1 API: JSON
 *    bodies, the `Auth: <api key>` header, `/api/v1/...` paths.
 *  - getServiceCatalog()/isCatalogLive() use the *legacy*,
 *    sms-activate-compatible `/stubs/handler_api.php?action=getPrices`
 *    endpoint instead (query-string `api_key`, not the `Auth` header) —
 *    the modern `/api/v1/prices-info` only returns one service per call
 *    with no confirmed bulk-list mode, while the legacy action returns
 *    every service's price+stock in one request, which is what the
 *    catalog picker (and the public Services page's stock display) need.
 *
 * ⚠️ Two specifics the docs don't state outright — verify against a real
 * account before relying on this in production, same caveat sms-man's
 * adapter carries for its own unverified specifics:
 *  - `end_time`'s timezone: treated as UTC here.
 *  - What `status` becomes for a rental that expires with no code ever
 *    received — the docs only show `status` staying "active" the whole
 *    time (a received code shows up in `code`, not a status change), so
 *    "past end_time with no code" is treated as `cancelled` here, the
 *    same way TellabotAdapter.getStatus() treats an unrecognized state.
 *
 * Deliberately NOT implemented: Getatext's long/weekly rental and
 * multi-service-per-number endpoints — out of scope for this integration.
 */
@Injectable()
export class GetatextAdapter implements ProviderAdapter {
  readonly name = 'getatext';
  private readonly logger = new Logger(GetatextAdapter.name);
  private readonly http: AxiosInstance;
  private readonly legacyHttp: AxiosInstance;

  constructor(
    private readonly config: ConfigService,
    private readonly prisma: PrismaService,
  ) {
    // No key baked in here — an admin can change it via the Providers page
    // at any time, so every call resolves the *current* value itself (see
    // resolveApiKey) rather than trusting whatever was true when this
    // singleton was constructed.
    // Getatext signals most errors with an HTTP 4xx *and* a
    // `{ status: 'error', message: ... }` body (verified live: a rent
    // request on an unfunded account comes back 400, not a 200 with an
    // error status). Without validateStatus, axios throws on the 4xx before
    // the `data.status !== 'success'` checks below ever run, so the real
    // reason is lost and the caller only sees "Request failed with status
    // code 400". Letting every status through keeps the body-level error
    // handling in each method as the single place errors are interpreted.
    this.http = axios.create({
      baseURL: 'https://getatext.com/api/v1',
      timeout: 10_000,
      validateStatus: () => true,
    });
    this.legacyHttp = axios.create({
      baseURL: 'https://getatext.com/stubs',
      timeout: 10_000,
      validateStatus: () => true,
    });
  }

  /** The gateway's own error text, or a fallback naming the HTTP status. */
  private errorText(data: unknown, httpStatus: number): string {
    if (data && typeof data === 'object') {
      const d = data as { message?: unknown; errors?: unknown };
      if (typeof d.message === 'string') return d.message;
      if (typeof d.errors === 'string') return d.errors;
      if (d.errors) return JSON.stringify(d.errors);
    }
    return `HTTP ${httpStatus}`;
  }

  /**
   * DB-first: a real credential set via the admin Providers page
   * (ProviderAccount.apiKeyEncrypted, AES-256-GCM — see
   * common/crypto/secret-cipher.ts) always wins over GETATEXT_API_KEY.
   * Falls back to the env var so an existing env-var deployment keeps
   * working unchanged. Throws when neither is configured.
   */
  private async resolveApiKey(): Promise<string> {
    const account = await this.prisma.providerAccount.findUnique({
      where: { providerName: this.name },
      select: { apiKeyEncrypted: true },
    });
    if (account?.apiKeyEncrypted) {
      return decryptSecret(
        account.apiKeyEncrypted,
        resolveCredentialsEncryptionKey(this.config),
      );
    }

    const envKey = this.config.get<string>('GETATEXT_API_KEY');
    if (envKey) return envKey;

    throw new Error(
      'Getatext credentials are not configured — set them via the admin Providers page, or GETATEXT_API_KEY.',
    );
  }

  async isCatalogLive(): Promise<boolean> {
    try {
      await this.resolveApiKey();
      return true;
    } catch {
      return false;
    }
  }

  async getBalanceCents(): Promise<number> {
    const apiKey = await this.resolveApiKey();
    const { data, status } = await this.http.get('/balance', {
      headers: { Auth: apiKey },
    });
    if (status >= 400 || data?.status !== 'success') {
      throw new Error(
        `Getatext getBalance failed: ${this.errorText(data, status)}`,
      );
    }
    return Math.round(Number(data.balance) * 100);
  }

  async getNumber(params: RentNumberParams): Promise<RentedNumber> {
    const apiKey = await this.resolveApiKey();
    const { data, status } = await this.http.post(
      '/rent-a-number',
      {
        service: params.providerServiceCode,
        ...(params.maxPriceCents !== undefined && {
          max_price: params.maxPriceCents / 100,
        }),
        ...(params.carrier && { carrier: params.carrier, keep_carrier: true }),
        ...(params.areaCode && {
          area_codes: params.areaCode,
          lock_area_code: true,
        }),
      },
      { headers: { Auth: apiKey } },
    );

    if (status >= 400 || data?.status !== 'success') {
      throw new Error(
        `Getatext getNumber failed: ${this.errorText(data, status)}`,
      );
    }

    return {
      providerActivationId: String(data.id),
      phoneNumber: String(data.number),
      // Getatext echoes its own per-request price; ignored, same rationale
      // as the other adapters — RentalsService prices from
      // ProviderServiceMap.providerCostCents, never a wholesale echo.
      costCents: 0,
      expiresInSeconds: this.secondsUntil(data.end_time),
    };
  }

  async getStatus(providerActivationId: string): Promise<ProviderStatusResult> {
    const apiKey = await this.resolveApiKey();
    const { data, status } = await this.http.post(
      '/rental-status',
      { id: Number(providerActivationId) },
      { headers: { Auth: apiKey } },
    );

    if (status >= 400) {
      throw new Error(
        `Getatext getStatus failed: ${this.errorText(data, status)}`,
      );
    }

    if (data.code) {
      return { status: 'received', code: String(data.code) };
    }
    if (data.status === 'cancelled' || data.status === 'completed') {
      return { status: 'cancelled', code: null };
    }
    // "active" with no code yet — but if we're already past the
    // provider-reported end_time, nothing more is coming (see the
    // class docstring's ⚠️ note: this transition isn't documented).
    const remaining = this.secondsUntil(data.end_time);
    if (remaining !== undefined && remaining <= 0) {
      return { status: 'cancelled', code: null };
    }
    return { status: 'waiting', code: null };
  }

  async cancel(providerActivationId: string): Promise<void> {
    try {
      const apiKey = await this.resolveApiKey();
      await this.http.post(
        '/cancel-rental',
        { id: Number(providerActivationId) },
        { headers: { Auth: apiKey } },
      );
    } catch (err) {
      this.logger.warn(
        `Failed to cancel Getatext rental ${providerActivationId}: ${err}`,
      );
    }
  }

  /**
   * Legacy `getPrices` action — see the class docstring for why this (not
   * the modern /api/v1/prices-info) is the catalog source. Response is
   * nested `{ "usa": { "<api_name>": { cost, count } }, "<numericCode>":
   * {...duplicate...} }`; only the "usa" key is read (Getatext is US-only,
   * confirmed in its own docs — the numeric-country-code key duplicates
   * the same data).
   */
  async getServiceCatalog(): Promise<ProviderCatalogEntry[]> {
    const apiKey = await this.resolveApiKey();
    const { data, status } = await this.legacyHttp.get('/handler_api.php', {
      params: { api_key: apiKey, action: 'getPrices', country: 'usa' },
    });

    if (status >= 400) {
      throw new Error(
        `Getatext getPrices failed: ${this.errorText(data, status)}`,
      );
    }

    const usaServices = (data?.usa ?? {}) as Record<
      string,
      { cost: number; count: number }
    >;
    return Object.entries(usaServices).map(([apiName, entry]) => ({
      providerServiceCode: apiName,
      shortTermAvailable: entry.count,
      wholesaleCostCents: Math.round(entry.cost * 100),
    }));
  }

  /** end_time is "YYYY-MM-DD HH:mm:ss", treated as UTC (undocumented — see class docstring's ⚠️). */
  private secondsUntil(endTime: string | undefined): number | undefined {
    if (!endTime) return undefined;
    const end = new Date(`${endTime.replace(' ', 'T')}Z`).getTime();
    if (Number.isNaN(end)) return undefined;
    return Math.round((end - Date.now()) / 1000);
  }
}
