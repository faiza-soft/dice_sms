import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import axios, { AxiosInstance } from 'axios';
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

  constructor(private readonly config: ConfigService) {
    this.http = axios.create({
      baseURL: 'https://api.sms-man.com/control',
      timeout: 10_000,
      params: { token: this.config.get<string>('SMS_MAN_API_KEY') },
    });
    // TODO(verify): confirm SMS-Man's numeric country_id for the target
    // market (US) against the live /countries endpoint before launch.
    this.countryId = this.config.get<string>('SMS_MAN_COUNTRY_ID', '12');
  }

  async getBalanceCents(): Promise<number> {
    const { data } = await this.http.get('/get-balance');
    return Math.round(Number(data.balance) * 100);
  }

  async getNumber(params: RentNumberParams): Promise<RentedNumber> {
    const { data } = await this.http.get('/get-number', {
      params: {
        application_id: params.providerServiceCode,
        country_id: this.countryId,
      },
    });

    if (data.error_code || data.error_msg) {
      throw new Error(`SMS-Man getNumber failed: ${data.error_msg ?? data.error_code}`);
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
    const { data } = await this.http.get('/get-sms', {
      params: { request_id: providerActivationId },
    });

    if (data.sms_code) {
      return { status: 'received', code: String(data.sms_code), fullText: data.sms_text };
    }
    if (data.error_code === 'wait_sms' || !data.sms_code) {
      return { status: 'waiting', code: null };
    }
    return { status: 'cancelled', code: null };
  }

  async cancel(providerActivationId: string): Promise<void> {
    try {
      // status=8 mirrors the industry-standard "reject/cancel" code used by
      // sms-activate-compatible APIs; confirm SMS-Man accepts the same value.
      await this.http.get('/set-status', {
        params: { request_id: providerActivationId, status: 8 },
      });
    } catch (err) {
      this.logger.warn(`Failed to cancel SMS-Man activation ${providerActivationId}: ${err}`);
    }
  }
}
