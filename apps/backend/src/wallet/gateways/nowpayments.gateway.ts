import { Injectable, ServiceUnavailableException, UnauthorizedException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import axios, { AxiosInstance } from 'axios';
import * as crypto from 'crypto';
import {
  CreatePaymentResult,
  PaymentGateway,
  PaymentWebhookResult,
} from '../interfaces/payment-gateway.interface';

/**
 * NOWPayments adapter — crypto-first deposits (docs/REQUIREMENTS.md §5: this
 * industry treats card processors as high-risk-averse, so crypto is the
 * primary rail, same as DaisySMS's own payment history).
 *
 * ⚠️ Request/webhook shapes below reflect NOWPayments' publicly documented
 * API as of this writing but were not re-verified against a live account
 * for this repo — confirm field names and the IPN signature algorithm
 * against a real NOWPayments dashboard/sandbox before processing real
 * money. This is the only file that needs to change if anything here is off.
 */
@Injectable()
export class NowPaymentsGateway implements PaymentGateway {
  private readonly http: AxiosInstance;
  private readonly apiKey: string;
  private readonly ipnSecret: string;

  constructor(private readonly config: ConfigService) {
    // Deliberately not a boot-time fail-fast (unlike JWT_SECRET/CORS_ORIGIN
    // in main.ts) — crypto deposits are one feature, not something every
    // deployment necessarily has real NOWPayments credentials for on day
    // one, and throwing here took the *entire app* down (auth, rentals,
    // everything) over a single optional integration. Same lazy-check-at-
    // use-time pattern as CloudinaryService.ensureConfigured() below —
    // createPayment() checks before making a request, and parseWebhook()
    // already fails closed (rejects every webhook, never a forgeable-
    // signature hole) when ipnSecret is blank.
    this.apiKey = this.config.get<string>('NOWPAYMENTS_API_KEY', '');
    this.ipnSecret = this.config.get<string>('NOWPAYMENTS_IPN_SECRET', '');

    this.http = axios.create({
      baseURL: 'https://api.nowpayments.io/v1',
      headers: { 'x-api-key': this.apiKey },
    });
  }

  async createPayment(
    orderId: string,
    priceAmountCents: number,
    payCurrency: string = 'usdttrc20',
  ): Promise<CreatePaymentResult> {
    if (!this.apiKey || !this.ipnSecret) {
      throw new ServiceUnavailableException(
        'Crypto deposits are not configured on this server (missing NOWPAYMENTS_API_KEY/NOWPAYMENTS_IPN_SECRET).',
      );
    }

    const { data } = await this.http.post('/payment', {
      price_amount: priceAmountCents / 100,
      price_currency: 'usd',
      pay_currency: payCurrency, // 'usdttrc20' or 'btc' — see CreateDepositDto.DEPOSIT_CURRENCIES
      order_id: orderId,
      ipn_callback_url: this.config.get<string>('NOWPAYMENTS_IPN_URL', ''),
    });

    return {
      gatewayPaymentId: String(data.payment_id),
      payAddress: data.pay_address,
      payAmount: String(data.pay_amount),
      payCurrency: data.pay_currency,
    };
  }

  parseWebhook(rawBody: string, signatureHeader: string | undefined): PaymentWebhookResult {
    if (!signatureHeader || !this.ipnSecret) {
      throw new UnauthorizedException('Missing IPN signature or secret not configured');
    }

    // NOWPayments signs the JSON body with keys sorted alphabetically before hashing.
    const parsed = JSON.parse(rawBody);
    const sortedBody = JSON.stringify(sortKeys(parsed));
    const expectedSignature = crypto
      .createHmac('sha512', this.ipnSecret)
      .update(sortedBody)
      .digest('hex');

    const expectedBuf = Buffer.from(expectedSignature, 'hex');
    const receivedBuf = Buffer.from(signatureHeader, 'hex');
    if (
      expectedBuf.length !== receivedBuf.length ||
      !crypto.timingSafeEqual(expectedBuf, receivedBuf)
    ) {
      throw new UnauthorizedException('Invalid IPN signature');
    }

    return {
      gatewayPaymentId: String(parsed.payment_id),
      orderId: String(parsed.order_id),
      status: parsed.payment_status,
      priceAmountCents: Math.round(Number(parsed.price_amount) * 100),
      payCurrency: parsed.pay_currency ? String(parsed.pay_currency) : undefined,
    };
  }
}

function sortKeys(obj: Record<string, unknown>): Record<string, unknown> {
  return Object.keys(obj)
    .sort()
    .reduce<Record<string, unknown>>((acc, key) => {
      acc[key] = obj[key];
      return acc;
    }, {});
}
