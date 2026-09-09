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
 * Tell A Bot adapter (tellabot.com) — secondary US-numbers provider.
 * Reference: https://www.tellabot.com/api_command_reference.php, reviewed
 * against the full published reference (see
 * docs/COMPLETE_SOFTWARE_DOCUMENTATION.md §24.6 for the complete comparison
 * and the design decisions below).
 *
 * Two deliberate departures from a plain 1:1 translation, both scoped to
 * this adapter only:
 *  1. `pollIntervalMs` is set to Tell A Bot's own documented minimum
 *     (>=15s between `request_status` polls) — the global 3s default would
 *     risk rate-limiting against this provider specifically.
 *  2. `getNumber` reports `expiresInSeconds` from the provider's own
 *     `till_expiration`, since it can differ from this system's configured
 *     per-service rentMinutes.
 *
 * Deliberately NOT implemented (see §24.6): Tell A Bot's webhook (no
 * signature/HMAC verification exists in their API, so it cannot be trusted
 * the way the payment-gateway webhook is — polling is used instead);
 * priority/`markup` bidding; multi-service single-MDN requests.
 */
@Injectable()
export class TellabotAdapter implements ProviderAdapter {
  readonly name = 'tellabot';
  readonly pollIntervalMs = 15_000;
  private readonly logger = new Logger(TellabotAdapter.name);
  private readonly http: AxiosInstance;

  constructor(
    private readonly config: ConfigService,
    private readonly prisma: PrismaService,
  ) {
    // No credentials baked in here — an admin can change them via the
    // Providers page at any time, so every call resolves the *current*
    // value itself (see resolveCredentials) rather than trusting whatever
    // was true when this singleton was constructed.
    this.http = axios.create({
      baseURL: 'https://www.tellabot.com/api_command.php',
      timeout: 10_000,
    });
  }

  /**
   * DB-first: a real credential set via the admin Providers page
   * (ProviderAccount.apiKeyEncrypted/apiUsernameEncrypted, AES-256-GCM —
   * see common/crypto/secret-cipher.ts) always wins over the env vars.
   * Falls back to TELLABOT_USER/TELLABOT_API_KEY so an existing env-var
   * deployment keeps working unchanged. Throws when neither is configured
   * — every call site needs both values to do anything real.
   */
  private async resolveCredentials(): Promise<{
    user: string;
    api_key: string;
  }> {
    const account = await this.prisma.providerAccount.findUnique({
      where: { providerName: this.name },
      select: { apiKeyEncrypted: true, apiUsernameEncrypted: true },
    });
    if (account?.apiKeyEncrypted && account.apiUsernameEncrypted) {
      const encryptionKey = resolveCredentialsEncryptionKey(this.config);
      return {
        user: decryptSecret(account.apiUsernameEncrypted, encryptionKey),
        api_key: decryptSecret(account.apiKeyEncrypted, encryptionKey),
      };
    }

    const envUser = this.config.get<string>('TELLABOT_USER');
    const envApiKey = this.config.get<string>('TELLABOT_API_KEY');
    if (envUser && envApiKey) {
      return { user: envUser, api_key: envApiKey };
    }

    throw new Error(
      'Tell A Bot credentials are not configured — set them via the admin Providers page, or TELLABOT_USER/TELLABOT_API_KEY.',
    );
  }

  async isCatalogLive(): Promise<boolean> {
    try {
      await this.resolveCredentials();
      return true;
    } catch {
      return false;
    }
  }

  async getBalanceCents(): Promise<number> {
    const auth = await this.resolveCredentials();
    const { data } = await this.http.get('', {
      params: { ...auth, cmd: 'balance' },
    });
    if (data.status !== 'ok') {
      throw new Error(`Tell A Bot getBalance failed: ${data.message}`);
    }
    return Math.round(Number(data.message) * 100);
  }

  async getNumber(params: RentNumberParams): Promise<RentedNumber> {
    const auth = await this.resolveCredentials();
    const { data } = await this.http.get('', {
      params: {
        ...auth,
        cmd: 'request',
        service: params.providerServiceCode,
        areacode: params.areaCode,
        // No `carrier` equivalent in Tell A Bot's API — intentionally not sent.
      },
    });

    if (data.status !== 'ok') {
      throw new Error(`Tell A Bot getNumber failed: ${data.message}`);
    }

    const entry = data.message[0];
    if (!entry?.mdn) {
      // This adapter never sends `markup`, so a normal request should
      // resolve to "Reserved" with a number immediately, or fail outright.
      // An empty mdn here means it was queued as "Awaiting MDN" instead —
      // treated as a hard failure rather than tracking a new pending state,
      // to keep rental creation's synchronous contract (REQ-010) intact.
      throw new Error(
        'Tell A Bot getNumber returned no number (unexpected "Awaiting MDN" state)',
      );
    }

    return {
      providerActivationId: String(entry.id),
      phoneNumber: String(entry.mdn),
      // Tell A Bot echoes its own per-request price; ignored, same rationale
      // as sms-man.adapter.ts — RentalsService prices from
      // ProviderServiceMap.providerCostCents, never a wholesale echo.
      costCents: 0,
      expiresInSeconds:
        entry.till_expiration !== undefined
          ? Number(entry.till_expiration)
          : undefined,
    };
  }

  async getStatus(providerActivationId: string): Promise<ProviderStatusResult> {
    const auth = await this.resolveCredentials();
    const { data } = await this.http.get('', {
      params: { ...auth, cmd: 'request_status', id: providerActivationId },
    });

    if (data.status !== 'ok') {
      // e.g. "Invalid request ID" — treat as resolved/gone rather than stuck waiting forever.
      return { status: 'cancelled', code: null };
    }

    const entry = data.message[0];

    if (entry.status === 'Completed') {
      const sms = await this.http.get('', {
        params: { ...auth, cmd: 'read_sms', id: providerActivationId },
      });
      const smsEntry = sms.data.status === 'ok' ? sms.data.message[0] : null;
      return {
        status: 'received',
        code: smsEntry?.pin ?? null,
        fullText: smsEntry?.reply,
      };
    }

    if (entry.status === 'Rejected' || entry.status === 'Timed Out') {
      return { status: 'cancelled', code: null };
    }

    // "Awaiting MDN" or "Reserved" — still waiting.
    return { status: 'waiting', code: null };
  }

  async cancel(providerActivationId: string): Promise<void> {
    try {
      const auth = await this.resolveCredentials();
      await this.http.get('', {
        params: { ...auth, cmd: 'reject', id: providerActivationId },
      });
    } catch (err) {
      this.logger.warn(
        `Failed to reject Tell A Bot MDN ${providerActivationId}: ${err}`,
      );
    }
  }

  /**
   * `list_services` — confirmed against Tell A Bot's own published API
   * reference (api_command_reference.php): omitting the `service` param
   * lists every service, each entry carrying `name`, `otp_available`
   * (short-term stock — the docs call this figure "approximate", not
   * live-exact), `ltr_available` (long-term stock, when the service
   * supports LTR), and the provider's own wholesale `price`/`ltr_price`
   * (dollar strings, same convention as `getBalanceCents` above). Used both
   * for real, non-fabricated stock display (see ServicesService) and to
   * populate the admin "Add Service" flow's provider-catalog picker
   * (see AdminProvidersService.getCatalog) — `recommended_markup` is
   * deliberately not parsed here: retail pricing is always an admin
   * decision, never provider-suggested.
   */
  async getServiceCatalog(): Promise<ProviderCatalogEntry[]> {
    const auth = await this.resolveCredentials();
    const { data } = await this.http.get('', {
      params: { ...auth, cmd: 'list_services' },
    });
    if (data.status !== 'ok') {
      throw new Error(`Tell A Bot list_services failed: ${data.message}`);
    }
    return (
      data.message as {
        name: string;
        otp_available: string;
        ltr_available?: string;
        price?: string;
        ltr_price?: string;
      }[]
    ).map((entry) => ({
      providerServiceCode: entry.name,
      shortTermAvailable: Number(entry.otp_available),
      longTermAvailable:
        entry.ltr_available !== undefined
          ? Number(entry.ltr_available)
          : undefined,
      wholesaleCostCents:
        entry.price !== undefined
          ? Math.round(Number(entry.price) * 100)
          : undefined,
      ltrWholesaleCostCents:
        entry.ltr_price !== undefined
          ? Math.round(Number(entry.ltr_price) * 100)
          : undefined,
    }));
  }
}
