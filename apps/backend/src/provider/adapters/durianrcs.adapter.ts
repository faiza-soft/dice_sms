import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { AxiosInstance } from 'axios';
import { PrismaService } from '../../prisma/prisma.service';
import { CALLING_CODES } from '../../rentals/calling-codes';
import {
  ProviderAdapter,
  ProviderCountryEntry,
  ProviderStatusResult,
  RentNumberParams,
  RentedNumber,
} from '../interfaces/provider-adapter.interface';
import { BaseHttpProviderAdapter } from './base-http-provider.adapter';

const CALLING_CODE_NAMES = new Map(CALLING_CODES);

/**
 * Durian RCS adapter (api.durianrcs.com) — wholesale SMS-verification
 * numbers. Reference: postman/durianrcs-api.postman_collection.json
 * (transcribed from the provider's own API doc pages).
 *
 * Two deliberate departures from a plain 1:1 translation, both scoped to
 * this adapter only:
 *  1. `providerActivationId` is a composite `"<pid>:<phoneNumber>"` string.
 *     Durian RCS requires the project ID (`pid`) on every follow-up call
 *     (getMsg, passMobile), but ProviderAdapter.getStatus()/cancel() only
 *     receive a single opaque string — so both halves are packed into the
 *     id returned by getNumber() and split back apart here.
 *  2. `serial` (Durian's single-vs-multiple-result flag, 1 or 2) is
 *     hardcoded to '2' everywhere — this adapter only ever rents exactly
 *     one number per getNumber() call, so there's nothing to persist.
 *
 * `getStatus()` calls Durian's `getMsg` endpoint directly rather than its
 * separate `getStatus` endpoint: getMsg's own code:404 ("SMS not ready")
 * doubles as the waiting signal, and code:200 carries the actual code in
 * `data` — Durian's dedicated getStatus endpoint reports "received" but
 * returns an empty data field, which would need a second call to getMsg
 * anyway to get the code itself.
 *
 * Deliberately NOT implemented: addBlack/getBlack (blacklist) have no
 * matching slot in ProviderAdapter; getServiceCatalog/isCatalogLive are
 * skipped because Durian's only stock endpoint (getCountryNumber) reports
 * per-project country/stock breakdown, not a cross-service catalog like
 * Tell A Bot's list_services — wiring it in as a catalog would misrepresent
 * what it returns, so the admin catalog picker falls back to demo data for
 * this provider instead, same as any adapter without live catalog support.
 * getCountryNumber IS wired in below as getCountryList(), which is exactly
 * the per-project country/stock shape it actually returns.
 *
 * getBalanceCents() assumes getUserInfo's `score` field is a decimal-dollar
 * balance (converted the same way every other adapter's balance figure is)
 * — the source doc doesn't state its units. Only affects a display/health
 * figure: RentalsService always prices off ProviderServiceMap.providerCostCents,
 * never an adapter-reported balance, so a wrong assumption here can't cause
 * a billing error, only a wrong number displayed.
 *
 * DURIANRCS_COUNTRY_CODE (the `cuy` value Durian RCS expects for US
 * numbers) isn't known from the source doc — left blank by default, which
 * surfaces as Durian's own "403 Incorrect country code" error rather than
 * silently guessing a value.
 */
@Injectable()
export class DurianRcsAdapter
  extends BaseHttpProviderAdapter
  implements ProviderAdapter
{
  readonly name = 'durian-rcs';
  private readonly http: AxiosInstance;

  constructor(config: ConfigService, prisma: PrismaService) {
    super(config, prisma);
    this.http = this.createHttpClient('https://api.durianrcs.com/oss/get_api');
  }

  /**
   * See BaseHttpProviderAdapter.resolveProviderCredentials — two-secret
   * shape (both must resolve from the same source; every call needs both).
   */
  private resolveCredentials(
    accountId: string,
  ): Promise<{ name: string; apiKey: string }> {
    return this.resolveProviderCredentials(
      accountId,
      {
        name: { dbField: 'apiUsernameEncrypted', envVar: 'DURIANRCS_NAME' },
        apiKey: { dbField: 'apiKeyEncrypted', envVar: 'DURIANRCS_API_KEY' },
      },
      'Durian RCS',
    );
  }

  private countryCode(): string {
    return this.config.get<string>('DURIANRCS_COUNTRY_CODE', '');
  }

  async isCatalogLive(accountId: string): Promise<boolean> {
    return this.isConfiguredCredentialsLive(() =>
      this.resolveCredentials(accountId),
    );
  }

  async getBalanceCents(accountId: string): Promise<number> {
    const auth = await this.resolveCredentials(accountId);
    const { data } = await this.http.get('/getUserInfo', {
      params: { name: auth.name, ApiKey: auth.apiKey },
    });
    if (data.code !== 200) {
      throw new Error(`Durian RCS getUserInfo failed: ${data.msg}`);
    }
    return Math.round(Number(data.data?.score ?? 0) * 100);
  }

  async getNumber(
    accountId: string,
    params: RentNumberParams,
  ): Promise<RentedNumber> {
    const auth = await this.resolveCredentials(accountId);
    const { data } = await this.http.get('/getMobile', {
      params: {
        name: auth.name,
        ApiKey: auth.apiKey,
        cuy: params.countryCode ?? this.countryCode(),
        pid: params.providerServiceCode,
        isblack: 0,
        serial: '2',
        secret_key: 'null',
      },
    });

    if (data.code !== 200 || !data.data) {
      throw new Error(`Durian RCS getMobile failed: ${data.msg}`);
    }

    const phoneNumber = String(
      Array.isArray(data.data) ? data.data[0] : data.data,
    );

    return {
      providerActivationId: `${params.providerServiceCode}:${phoneNumber}`,
      phoneNumber,
      // Durian RCS's getMobile doesn't echo a per-request price — same
      // rationale as every other adapter: RentalsService prices from
      // ProviderServiceMap.providerCostCents, never a wholesale echo.
      costCents: 0,
    };
  }

  async getStatus(
    accountId: string,
    providerActivationId: string,
  ): Promise<ProviderStatusResult> {
    const [pid, pn] = providerActivationId.split(':');
    const auth = await this.resolveCredentials(accountId);
    const { data } = await this.http.get('/getMsg', {
      params: {
        name: auth.name,
        ApiKey: auth.apiKey,
        pid,
        pn,
        serial: '2',
      },
    });

    if (data.code === 404) {
      // "SMS not ready, try again later" — the normal waiting state.
      return { status: 'waiting', code: null };
    }

    if (data.code !== 200) {
      // e.g. account blocked, invalid project ID — treat as resolved/gone
      // rather than stuck waiting forever.
      return { status: 'cancelled', code: null };
    }

    const code = Array.isArray(data.data) ? data.data[0] : data.data;
    return { status: 'received', code: code ? String(code) : null };
  }

  /**
   * getCountryNumber — real per-project stock broken down by country (the
   * `cuy` values here are the same calling-code-style values getMobile's
   * `cuy` param expects). Names come from this codebase's own CALLING_CODES
   * table (rentals/calling-codes.ts) rather than a second hand-maintained
   * list; a cuy not in that table falls back to a plain "Country <cuy>"
   * label rather than guessing.
   */
  async getCountryList(
    accountId: string,
    providerServiceCode: string,
  ): Promise<ProviderCountryEntry[]> {
    const auth = await this.resolveCredentials(accountId);
    const { data } = await this.http.get('/getCountryNumber', {
      params: {
        name: auth.name,
        ApiKey: auth.apiKey,
        pid: providerServiceCode,
      },
    });
    if (data.code !== 200 || !Array.isArray(data.data)) return [];
    return data.data.map((entry: { count: number; cuy: string }) => ({
      code: entry.cuy,
      name: CALLING_CODE_NAMES.get(entry.cuy) ?? `Country ${entry.cuy}`,
      availableCount: entry.count,
    }));
  }

  async cancel(accountId: string, providerActivationId: string): Promise<void> {
    try {
      const [pid, pn] = providerActivationId.split(':');
      const auth = await this.resolveCredentials(accountId);
      await this.http.get('/passMobile', {
        params: {
          name: auth.name,
          ApiKey: auth.apiKey,
          pid,
          pn,
          serial: '2',
        },
      });
    } catch (err) {
      this.logger.warn(
        `Failed to release Durian RCS number ${providerActivationId}: ${err instanceof Error ? err.message : String(err)}`,
      );
    }
  }
}
