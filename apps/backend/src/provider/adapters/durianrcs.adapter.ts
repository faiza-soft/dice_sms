import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { AxiosInstance } from 'axios';
import { PrismaService } from '../../prisma/prisma.service';
import {
  ProviderAdapter,
  ProviderCountryEntry,
  ProviderStatusResult,
  RentNumberParams,
  RentedNumber,
} from '../interfaces/provider-adapter.interface';
import { BaseHttpProviderAdapter } from './base-http-provider.adapter';

/** getMsg codes meaning "no SMS yet, keep polling": 908 (SMS not found, try again later) and 407 (refresh and retry). */
const GET_MSG_WAITING_CODES = [908, 407];

/**
 * Durian RCS adapter (api.durianrcs.com/out/ext_api) — wholesale
 * SMS-verification numbers. Reference: the provider's own API doc page
 * ("Interface document version: v2.0").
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
 * separate `getStatus` endpoint: getMsg's code:200 carries the actual code
 * in `data`, while Durian's dedicated getStatus endpoint reports "received"
 * but returns an empty data field, which would need a second call to getMsg
 * anyway to get the code itself. getMsg's "no SMS yet" signals are 908 and
 * 407 (GET_MSG_WAITING_CODES); every other non-200 code (405 "failed to
 * receive SMS", blocked account, invalid pid/number) is terminal.
 *
 * `pollIntervalMs` is 15s: Durian's doc says to call getMsg once every 15
 * seconds, and its error list includes 409 "request frequency too high" —
 * the global 3s default would risk throttling against this provider.
 *
 * Deliberately NOT implemented: addBlack/getBlack (blacklist) have no
 * matching slot in ProviderAdapter; getMobileCode (getMobile plus the
 * number's country code) and Durian's own getStatus endpoint add nothing
 * this adapter needs; getServiceCatalog/isCatalogLive are skipped because
 * Durian's only stock endpoint (getCountryPhoneNum) reports a country →
 * count breakdown, not a cross-service catalog like Tell A Bot's
 * list_services — wiring it in as a catalog would misrepresent what it
 * returns, so the admin catalog picker falls back to demo data for this
 * provider instead, same as any adapter without live catalog support.
 * getCountryPhoneNum IS wired in below as getCountryList().
 *
 * getBalanceCents() — getUserInfo's `score` field is a Durian *credit*
 * balance, not dollars (confirmed against a live top-up: a 17,020-credit
 * deposit reported score=17020, not 170.20). Converted via
 * SiteSetting.durianCreditsPerDollar (default 680, the same admin-tunable
 * rate step3's Durian catalog import priced every service's
 * providerCostCents from — see service-pricing docs). Only affects a
 * display/health figure: RentalsService always prices off
 * ProviderServiceMap.providerCostCents, never an adapter-reported balance,
 * so a wrong rate here can't cause a billing error, only a wrong number
 * displayed/alerted on (ProviderBalanceMonitorService's low-balance check).
 *
 * `cuy` is Durian's two-letter lowercase country code ("us", "th", "in" —
 * NOT a calling code; confirmed from a live getCountryPhoneNum response).
 * DURIANRCS_COUNTRY_CODE should be "us" for US numbers. Left blank by
 * default (no silent guess), but note Durian's doc says `cuy` is optional
 * and "by default all countries" — a blank value means Durian may hand back
 * a number from any country, so set it before enabling this provider.
 *
 * `supportsLongTerm` is false: Durian's own doc says a number is released
 * automatically 5 minutes after it's issued, so it can never stay assigned
 * to one customer across days the way an LTR rental needs.
 *
 * `getCountryList()` deliberately narrows Durian's real response (100+
 * countries with stock) down to just "us" — every other DiceSMS provider is
 * US-numbers-only, and the catalog imported from Durian's dashboard was
 * priced per service with no per-country breakdown, so exposing the other
 * countries here would let a customer pick a country the imported price was
 * never actually quoted for.
 */
@Injectable()
export class DurianRcsAdapter
  extends BaseHttpProviderAdapter
  implements ProviderAdapter
{
  readonly name = 'durian-rcs';
  readonly pollIntervalMs = 15_000;
  readonly supportsLongTerm = false;
  private readonly http: AxiosInstance;

  constructor(config: ConfigService, prisma: PrismaService) {
    super(config, prisma);
    this.http = this.createHttpClient('https://api.durianrcs.com/out/ext_api');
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
    const settings = await this.prisma.siteSetting.upsert({
      where: { id: 'singleton' },
      update: {},
      create: { id: 'singleton' },
    });
    const credits = Number(data.data?.score ?? 0);
    return Math.round((credits * 100) / settings.durianCreditsPerDollar);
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
        num: 1,
        noblack: 0,
        serial: '2',
        secret_key: 'null',
        vip: 'null',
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

    if (GET_MSG_WAITING_CODES.includes(data.code)) {
      // The normal waiting state — the SMS just hasn't arrived yet.
      return { status: 'waiting', code: null };
    }

    if (data.code !== 200) {
      // e.g. 405 (failed to receive SMS), account blocked, invalid project
      // ID — treat as resolved/gone rather than stuck waiting forever.
      return { status: 'cancelled', code: null };
    }

    const code = Array.isArray(data.data) ? data.data[0] : data.data;
    return { status: 'received', code: code ? String(code) : null };
  }

  /**
   * getCountryPhoneNum — real stock broken down by country, returned as an
   * object keyed by `cuy` (`{"us": 144, "th": 311, ...}`), the same
   * two-letter codes getMobile's `cuy` param expects. Names come from the
   * runtime's own region-name data (Intl.DisplayNames) rather than a
   * hand-maintained list. Zero-stock countries are dropped — nothing to rent.
   */
  async getCountryList(
    accountId: string,
    providerServiceCode: string,
  ): Promise<ProviderCountryEntry[]> {
    const auth = await this.resolveCredentials(accountId);
    const { data } = await this.http.get('/getCountryPhoneNum', {
      params: {
        name: auth.name,
        ApiKey: auth.apiKey,
        pid: providerServiceCode,
        vip: 'null',
      },
    });
    if (data.code !== 200 || !data.data || typeof data.data !== 'object') {
      return [];
    }
    const regionNames = new Intl.DisplayNames(['en'], { type: 'region' });
    // Narrowed to "us" only — see the class docstring.
    return Object.entries(data.data as Record<string, number>)
      .filter(([cuy, count]) => cuy === 'us' && count > 0)
      .map(([cuy, count]) => ({
        code: cuy,
        name: regionNames.of(cuy.toUpperCase()) ?? cuy.toUpperCase(),
        availableCount: count,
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
