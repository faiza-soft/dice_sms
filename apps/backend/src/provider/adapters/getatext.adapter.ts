import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { AxiosInstance } from 'axios';
import { PrismaService } from '../../prisma/prisma.service';
import {
  ProviderAdapter,
  ProviderCatalogEntry,
  ProviderStatusResult,
  RentNumberParams,
  RentedNumber,
} from '../interfaces/provider-adapter.interface';
import { BaseHttpProviderAdapter } from './base-http-provider.adapter';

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
 * Confirmed live (2026-12-15), not stated in the docs:
 *  - `end_time` is US Eastern wall-clock time, not UTC. Reading it as UTC
 *    put every deadline hours in the past and cancelled each rental on its
 *    first poll.
 *  - `number` comes without the country code ("8062249251").
 *  - `/rental-status` allows about one call per second (429 beyond that).
 *
 * Still unconfirmed: what `status` becomes for a rental that expires with no
 * code — "past end_time with no code" is treated as `cancelled`.
 *
 * Deliberately NOT implemented: Getatext's long/weekly rental and
 * multi-service-per-number endpoints — out of scope for this integration.
 */
@Injectable()
export class GetatextAdapter
  extends BaseHttpProviderAdapter
  implements ProviderAdapter
{
  readonly name = 'getatext';
  readonly pollIntervalMs = 5_000;
  // Long/weekly rental is deliberately not implemented here (see this
  // class's docstring) — explicit false, not left to RentalsService's
  // default, so an LTR request is actually rejected rather than silently
  // falling through to a short-term getNumber() call.
  readonly supportsLongTerm = false;
  private readonly http: AxiosInstance;
  private readonly legacyHttp: AxiosInstance;

  constructor(config: ConfigService, prisma: PrismaService) {
    super(config, prisma);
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
    this.http = this.createHttpClient('https://getatext.com/api/v1', {
      validateStatus: () => true,
    });
    this.legacyHttp = this.createHttpClient('https://getatext.com/stubs', {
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

  /** See BaseHttpProviderAdapter.resolveProviderCredentials — single-secret shape. */
  private resolveApiKey(accountId: string): Promise<string> {
    return this.resolveProviderCredentials(
      accountId,
      { apiKey: { dbField: 'apiKeyEncrypted', envVar: 'GETATEXT_API_KEY' } },
      'Getatext',
    ).then((r) => r.apiKey);
  }

  async isCatalogLive(accountId: string): Promise<boolean> {
    return this.isConfiguredCredentialsLive(() =>
      this.resolveApiKey(accountId),
    );
  }

  async getBalanceCents(accountId: string): Promise<number> {
    const apiKey = await this.resolveApiKey(accountId);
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

  async getNumber(
    accountId: string,
    params: RentNumberParams,
  ): Promise<RentedNumber> {
    const apiKey = await this.resolveApiKey(accountId);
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
      phoneNumber: this.withCountryCode(String(data.number)),
      // Getatext echoes its own per-request price; ignored, same rationale
      // as the other adapters — RentalsService prices from
      // ProviderServiceMap.providerCostCents, never a wholesale echo.
      costCents: 0,
      expiresInSeconds: this.secondsUntil(data.end_time),
    };
  }

  async getStatus(
    accountId: string,
    providerActivationId: string,
  ): Promise<ProviderStatusResult> {
    const apiKey = await this.resolveApiKey(accountId);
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
    // provider-reported end_time, nothing more is coming.
    const remaining = this.secondsUntil(data.end_time);
    if (remaining !== undefined && remaining <= 0) {
      return { status: 'cancelled', code: null };
    }
    return { status: 'waiting', code: null };
  }

  async cancel(accountId: string, providerActivationId: string): Promise<void> {
    try {
      const apiKey = await this.resolveApiKey(accountId);
      const send = () =>
        this.http.post(
          '/cancel-rental',
          { id: Number(providerActivationId) },
          { headers: { Auth: apiKey } },
        );
      let res = await send();
      if (res.status === 429) {
        await new Promise((resolve) => setTimeout(resolve, 1_500));
        res = await send();
      }
      // 4xx doesn't throw here (see validateStatus) — a number left running
      // at the provider can still cost us money, so it must not pass silently.
      if (res.status >= 400) {
        throw new Error(this.errorText(res.data, res.status));
      }
    } catch (err) {
      this.logger.warn(
        `Failed to cancel Getatext rental ${providerActivationId}: ${err instanceof Error ? err.message : String(err)}`,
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
  async getServiceCatalog(accountId: string): Promise<ProviderCatalogEntry[]> {
    const apiKey = await this.resolveApiKey(accountId);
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

  /** Every number is a US one, sent as its bare 10 digits. */
  private withCountryCode(number: string): string {
    const digits = number.replace(/\D/g, '');
    return digits.length === 10 ? `1${digits}` : digits;
  }

  /** end_time is "YYYY-MM-DD HH:mm:ss" in US Eastern time. */
  private secondsUntil(endTime: string | undefined): number | undefined {
    if (!endTime) return undefined;
    const asIfUtc = Date.parse(`${endTime.replace(' ', 'T')}Z`);
    if (Number.isNaN(asIfUtc)) return undefined;
    // The offset has to be read at the real instant, so refine it once —
    // otherwise it's an hour out for times near a daylight-saving switch.
    const guess = asIfUtc - easternOffsetMs(asIfUtc);
    const end = asIfUtc - easternOffsetMs(guess);
    return Math.round((end - Date.now()) / 1000);
  }
}

/** US Eastern's offset from UTC at a given instant: -5h in winter, -4h in summer. */
function easternOffsetMs(instant: number): number {
  const name =
    new Intl.DateTimeFormat('en-US', {
      timeZone: 'America/New_York',
      timeZoneName: 'longOffset',
    })
      .formatToParts(instant)
      .find((part) => part.type === 'timeZoneName')?.value ?? '';
  const match = /GMT([+-])(\d{2}):(\d{2})/.exec(name);
  if (!match) return -5 * 60 * 60 * 1000;
  const minutes = Number(match[2]) * 60 + Number(match[3]);
  return (match[1] === '-' ? -1 : 1) * minutes * 60_000;
}
