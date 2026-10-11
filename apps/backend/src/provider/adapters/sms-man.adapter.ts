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

/**
 * SMS-Man adapter — primary provider (see docs/ARCHITECTURE_DECISIONS.md ADR-001:
 * best independent reliability rating of the surviving providers after
 * SMS-Activate's shutdown).
 *
 * ⚠️ Endpoint shape below is reconstructed from SMS-Man's public API
 * documentation (sms-man.com/api) and its official client libraries
 * (github.com/smsmancom/smsman) — the docs site itself blocks automated
 * fetches, so verify exact param names/response shapes against a real
 * account before relying on this in production. Nothing else in the
 * codebase should depend on these specifics — only this adapter does.
 */
@Injectable()
export class SmsManAdapter
  extends BaseHttpProviderAdapter
  implements ProviderAdapter
{
  readonly name = 'sms-man';
  // No long/weekly rental endpoint is implemented here — explicit false,
  // not left to RentalsService's default, so an LTR request is actually
  // rejected rather than silently falling through to a short-term
  // getNumber() call.
  readonly supportsLongTerm = false;
  private readonly http: AxiosInstance;
  private readonly countryId: string;

  constructor(config: ConfigService, prisma: PrismaService) {
    super(config, prisma);
    // No token baked in here — an admin can change it via the Providers
    // page at any time, so every call resolves the *current* value itself
    // (see resolveToken) rather than trusting whatever was true when this
    // singleton was constructed.
    this.http = this.createHttpClient('https://api.sms-man.com/control');
    // Default when the caller doesn't pick a country via getCountryList() —
    // still an unverified guess (never confirmed against a real account),
    // but getCountryList() below now makes it possible to actually check.
    this.countryId = this.config.get<string>('SMS_MAN_COUNTRY_ID', '12');
  }

  /** See BaseHttpProviderAdapter.resolveProviderCredentials — single-secret shape. */
  private resolveToken(accountId: string): Promise<string> {
    return this.resolveProviderCredentials(
      accountId,
      { token: { dbField: 'apiKeyEncrypted', envVar: 'SMS_MAN_API_KEY' } },
      'SMS-Man',
    ).then((r) => r.token);
  }

  async getBalanceCents(accountId: string): Promise<number> {
    const token = await this.resolveToken(accountId);
    const { data } = await this.http.get('/get-balance', { params: { token } });
    if (data.error_code || data.error_msg) {
      throw new Error(
        `SMS-Man getBalance failed: ${data.error_msg ?? data.error_code}`,
      );
    }
    const balance = Number(data.balance);
    if (!Number.isFinite(balance)) {
      throw new Error(
        `SMS-Man getBalance returned an unrecognized response (non-numeric balance): ${JSON.stringify(data)}`,
      );
    }
    return Math.round(balance * 100);
  }

  async getNumber(
    accountId: string,
    params: RentNumberParams,
  ): Promise<RentedNumber> {
    const token = await this.resolveToken(accountId);
    const { data } = await this.http.get('/get-number', {
      params: {
        token,
        application_id: params.providerServiceCode,
        country_id: params.countryCode ?? this.countryId,
      },
    });

    if (data.error_code || data.error_msg) {
      throw new Error(
        `SMS-Man getNumber failed: ${data.error_msg ?? data.error_code}`,
      );
    }
    // The absence of error_code/error_msg alone doesn't prove success — a
    // differently-shaped error, a proxy/CDN error page parsed as JSON, or
    // an API change could return neither error fields nor request_id/
    // number. Without this, that silently persisted a rental with
    // providerActivationId/phoneNumber literally the string "undefined".
    if (!data.request_id || !data.number) {
      throw new Error(
        `SMS-Man getNumber returned an unrecognized response (missing request_id/number): ${JSON.stringify(data)}`,
      );
    }

    return {
      providerActivationId: String(data.request_id),
      phoneNumber: String(data.number),
      // SMS-Man doesn't return a per-request cost from get-number; the
      // caller (RentalService) prices this from ProviderServiceMap.providerCostCents
      // rather than trusting a wholesale-side echoed price.
      costCents: 0,
    };
  }

  async getStatus(
    accountId: string,
    providerActivationId: string,
  ): Promise<ProviderStatusResult> {
    const token = await this.resolveToken(accountId);
    const { data } = await this.http.get('/get-sms', {
      params: { token, request_id: providerActivationId },
    });

    if (data.sms_code) {
      return {
        status: 'received',
        code: String(data.sms_code),
        fullText: data.sms_text,
      };
    }
    // `wait_sms` is SMS-Man's documented "no code yet" signal — anything
    // else (a different error_code, or no error_code and no sms_code at
    // all) means the activation is done producing a code and this rental
    // should be closed now rather than polled until its own expiresAt.
    // Previously this branch also matched `!data.sms_code`, which is always
    // true once the `received` check above has already failed — that made
    // every non-code response map to `waiting` and left `cancelled` dead.
    if (data.error_code === 'wait_sms') {
      return { status: 'waiting', code: null };
    }
    return { status: 'cancelled', code: null };
  }

  /**
   * SMS-Man's own `/countries` endpoint — confirmed live via a direct curl
   * during research (a bare request returns `wrong_token`, not 404). Not
   * per-service — SMS-Man's country list is global, so the
   * providerServiceCode param is unused here.
   */
  async getCountryList(accountId: string): Promise<ProviderCountryEntry[]> {
    const token = await this.resolveToken(accountId);
    const { data } = await this.http.get('/countries', { params: { token } });
    if (!Array.isArray(data)) return [];
    return data.map((c: { id: number | string; title: string }) => ({
      code: String(c.id),
      name: c.title,
    }));
  }

  async cancel(accountId: string, providerActivationId: string): Promise<void> {
    try {
      const token = await this.resolveToken(accountId);
      // status=8 mirrors the industry-standard "reject/cancel" code used by
      // sms-activate-compatible APIs; confirm SMS-Man accepts the same value.
      await this.http.get('/set-status', {
        params: { token, request_id: providerActivationId, status: 8 },
      });
    } catch (err) {
      this.logger.warn(
        `Failed to cancel SMS-Man activation ${providerActivationId}: ${err instanceof Error ? err.message : String(err)}`,
      );
    }
  }
}
