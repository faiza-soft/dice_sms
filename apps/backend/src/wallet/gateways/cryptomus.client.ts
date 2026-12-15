import {
  Injectable,
  ServiceUnavailableException,
  UnauthorizedException,
} from '@nestjs/common';
import { createHash, timingSafeEqual } from 'crypto';

const BASE_URL = 'https://api.cryptomus.com/v1';
const TIMEOUT_MS = 10_000;

export interface CryptomusCredentials {
  merchantId: string;
  apiKey: string;
}

/** The subset of Cryptomus' invoice object this app reads. */
export interface CryptomusInvoice {
  uuid: string;
  order_id: string;
  /** Invoiced amount, in `currency` — e.g. "25.00" USD. */
  amount: string;
  currency: string;
  payment_status?: string;
  status?: string;
  /** What the customer actually sent, in the coin they paid with. */
  payment_amount?: string | number | null;
  /** The same, in USD — before Cryptomus' commission. */
  payment_amount_usd?: string | number | null;
  /** What reaches our Cryptomus balance after commission, in that coin. */
  merchant_amount?: string | number | null;
  commission?: string | number | null;
  payer_currency?: string | null;
  txid?: string | null;
  url?: string;
}

/** Cryptomus answered, and said no (bad key, unknown order, ...) — as opposed to being unreachable. */
export class CryptomusRejectedError extends Error {}

/**
 * Thin, stateless wrapper over Cryptomus' merchant API
 * (https://doc.cryptomus.com/merchant-api). Credentials are passed per call
 * because an admin can change them at runtime.
 */
@Injectable()
export class CryptomusClient {
  createInvoice(
    creds: CryptomusCredentials,
    input: {
      orderId: string;
      amountCents: number;
      callbackUrl?: string;
      returnUrl?: string;
    },
  ): Promise<CryptomusInvoice> {
    return this.call<CryptomusInvoice>(creds, '/payment', {
      amount: (input.amountCents / 100).toFixed(2),
      currency: 'USD',
      order_id: input.orderId,
      // Nothing added on top: the customer pays exactly what they typed, and
      // is credited what's left after Cryptomus' commission.
      subtract: 0,
      ...(input.callbackUrl && { url_callback: input.callbackUrl }),
      ...(input.returnUrl && {
        url_return: input.returnUrl,
        url_success: input.returnUrl,
      }),
    });
  }

  getInvoice(
    creds: CryptomusCredentials,
    orderId: string,
  ): Promise<CryptomusInvoice> {
    return this.call<CryptomusInvoice>(creds, '/payment/info', {
      order_id: orderId,
    });
  }

  /** Cheapest authenticated call with no side effects — throws when the credentials are wrong. */
  async testConnection(creds: CryptomusCredentials): Promise<void> {
    await this.call(creds, '/payment/services', {});
  }

  /**
   * Throws unless the body was signed with our API key. Cryptomus signs
   * PHP's json_encode output, which escapes "/" as "\/" — JSON.stringify
   * doesn't, so that has to be put back before hashing.
   */
  verifyWebhook(rawBody: string, apiKey: string): { order_id?: unknown } {
    let parsed: Record<string, unknown> | null;
    try {
      parsed = JSON.parse(rawBody) as Record<string, unknown> | null;
    } catch {
      throw new UnauthorizedException('Invalid webhook body');
    }
    const { sign, ...payload } = parsed ?? {};
    const expected = this.sign(
      JSON.stringify(payload).replace(/\//g, '\\/'),
      apiKey,
    );
    const received = Buffer.from(typeof sign === 'string' ? sign : '');
    const expectedBuf = Buffer.from(expected);
    if (
      received.length !== expectedBuf.length ||
      !timingSafeEqual(received, expectedBuf)
    ) {
      throw new UnauthorizedException('Invalid webhook signature');
    }
    return payload;
  }

  /** MD5 is Cryptomus' own documented scheme, not a choice made here. */
  private sign(body: string, apiKey: string): string {
    return createHash('md5')
      .update(Buffer.from(body, 'utf8').toString('base64') + apiKey)
      .digest('hex');
  }

  private async call<T>(
    creds: CryptomusCredentials,
    path: string,
    payload: Record<string, unknown>,
  ): Promise<T> {
    const body = JSON.stringify(payload);
    let res: Response;
    let json: {
      state?: number;
      result?: T;
      message?: string;
      errors?: Record<string, string[]>;
    } | null;
    try {
      res = await fetch(`${BASE_URL}${path}`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          merchant: creds.merchantId,
          sign: this.sign(body, creds.apiKey),
        },
        body,
        signal: AbortSignal.timeout(TIMEOUT_MS),
      });
      json = (await res.json()) as typeof json;
    } catch (err) {
      throw new ServiceUnavailableException(
        `Could not reach Cryptomus: ${err instanceof Error ? err.message : 'network error'}`,
      );
    }
    if (res.status >= 500) {
      throw new ServiceUnavailableException(
        `Cryptomus is having problems (HTTP ${res.status})`,
      );
    }
    if (!res.ok || json?.state !== 0 || !json.result) {
      const detail =
        json?.message ??
        Object.values(json?.errors ?? {})
          .flat()
          .join(', ');
      throw new CryptomusRejectedError(detail || `HTTP ${res.status}`);
    }
    return json.result;
  }
}
