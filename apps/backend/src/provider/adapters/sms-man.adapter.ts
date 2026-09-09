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
  ProviderStatusResult,
  RentNumberParams,
  RentedNumber,
} from '../interfaces/provider-adapter.interface';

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
export class SmsManAdapter implements ProviderAdapter {
  readonly name = 'sms-man';
  private readonly logger = new Logger(SmsManAdapter.name);
  private readonly http: AxiosInstance;
  private readonly countryId: string;

  constructor(
    private readonly config: ConfigService,
    private readonly prisma: PrismaService,
  ) {
    // No token baked in here — an admin can change it via the Providers
    // page at any time, so every call resolves the *current* value itself
    // (see resolveCredentials) rather than trusting whatever was true when
    // this singleton was constructed.
    this.http = axios.create({
      baseURL: 'https://api.sms-man.com/control',
      timeout: 10_000,
    });
    // TODO(verify): confirm SMS-Man's numeric country_id for the target
    // market (US) against the live /countries endpoint before launch.
    this.countryId = this.config.get<string>('SMS_MAN_COUNTRY_ID', '12');
  }

  /**
   * DB-first: a real credential set via the admin Providers page
   * (ProviderAccount.apiKeyEncrypted, AES-256-GCM — see
   * common/crypto/secret-cipher.ts) always wins over SMS_MAN_API_KEY.
   * Falls back to the env var so an existing env-var deployment keeps
   * working unchanged. Throws when neither is configured.
   */
  private async resolveToken(): Promise<string> {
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

    const envKey = this.config.get<string>('SMS_MAN_API_KEY');
    if (envKey) return envKey;

    throw new Error(
      'SMS-Man credentials are not configured — set them via the admin Providers page, or SMS_MAN_API_KEY.',
    );
  }

  async getBalanceCents(): Promise<number> {
    const token = await this.resolveToken();
    const { data } = await this.http.get('/get-balance', { params: { token } });
    return Math.round(Number(data.balance) * 100);
  }

  async getNumber(params: RentNumberParams): Promise<RentedNumber> {
    const token = await this.resolveToken();
    const { data } = await this.http.get('/get-number', {
      params: {
        token,
        application_id: params.providerServiceCode,
        country_id: this.countryId,
      },
    });

    if (data.error_code || data.error_msg) {
      throw new Error(
        `SMS-Man getNumber failed: ${data.error_msg ?? data.error_code}`,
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

  async getStatus(providerActivationId: string): Promise<ProviderStatusResult> {
    const token = await this.resolveToken();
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
    if (data.error_code === 'wait_sms' || !data.sms_code) {
      return { status: 'waiting', code: null };
    }
    return { status: 'cancelled', code: null };
  }

  async cancel(providerActivationId: string): Promise<void> {
    try {
      const token = await this.resolveToken();
      // status=8 mirrors the industry-standard "reject/cancel" code used by
      // sms-activate-compatible APIs; confirm SMS-Man accepts the same value.
      await this.http.get('/set-status', {
        params: { token, request_id: providerActivationId, status: 8 },
      });
    } catch (err) {
      this.logger.warn(
        `Failed to cancel SMS-Man activation ${providerActivationId}: ${err}`,
      );
    }
  }
}
