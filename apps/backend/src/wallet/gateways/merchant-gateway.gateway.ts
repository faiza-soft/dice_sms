import {
  BadRequestException,
  Injectable,
  Logger,
  ServiceUnavailableException,
  UnauthorizedException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import * as crypto from 'crypto';
import { resolveSiteUrl } from '../../common/site-url';
import {
  CreatePaymentResult,
  PaymentGateway,
  PaymentWebhookResult,
} from '../interfaces/payment-gateway.interface';

interface CreateInvoiceResponse {
  data?: {
    createInvoice: {
      invoiceNo: string;
      checkoutUrl: string | null;
      status: string;
      amountUsd: number;
      currency: string;
    };
  };
  errors?: { message: string }[];
}

/** Statuses this gateway's outbound webhook can report — confirmed via GraphQL introspection against the real backend. */
const STATUS_MAP: Record<string, PaymentWebhookResult['status']> = {
  pending: 'waiting',
  paid: 'finished',
  expired: 'expired',
  failed: 'failed',
  cancelled: 'failed',
  refunded: 'failed', // deposits are one-way; a refund after crediting isn't reconciled automatically — same limitation the prior gateway had
};

/**
 * Routes crypto deposits through our own payment-gateway-api project
 * (a separate merchant-payment-gateway service we operate, itself wired to
 * CoinGate) instead of talking to a crypto processor directly — see the
 * conversation this replaced NowPaymentsGateway from: the business wants a
 * single owned payment gateway, not multiple third-party integrations.
 *
 * This is a hosted-checkout flow, not an address-in-page one: createInvoice
 * returns a checkoutUrl on the gateway's own domain (which itself proxies to
 * CoinGate's hosted page), and the currency (BTC/USDT/etc) is chosen there,
 * not by us — CreateInvoiceInput has no pay-currency field to pass one.
 *
 * Deliberately not a boot-time fail-fast (same reasoning as the gateway this
 * replaced) — throws only when a deposit is actually attempted.
 */
@Injectable()
export class MerchantGatewayGateway implements PaymentGateway {
  private readonly logger = new Logger(MerchantGatewayGateway.name);
  private readonly baseUrl: string;
  private readonly keyId: string;
  private readonly secret: string;
  private readonly slug: string;
  private readonly webhookSecret: string;

  constructor(private readonly config: ConfigService) {
    this.baseUrl = this.config
      .get<string>('MERCHANT_GATEWAY_BASE_URL', '')
      .replace(/\/+$/, '');
    this.keyId = this.config.get<string>('MERCHANT_GATEWAY_KEY_ID', '');
    this.secret = this.config.get<string>('MERCHANT_GATEWAY_SECRET', '');
    this.slug = this.config.get<string>('MERCHANT_GATEWAY_SLUG', '');
    this.webhookSecret = this.config.get<string>(
      'MERCHANT_GATEWAY_WEBHOOK_SECRET',
      '',
    );
  }

  async createPayment(
    _orderId: string,
    priceAmountCents: number,
  ): Promise<CreatePaymentResult> {
    if (!this.baseUrl || !this.keyId || !this.secret || !this.slug) {
      throw new ServiceUnavailableException(
        'Crypto deposits are not configured on this server (missing MERCHANT_GATEWAY_* settings).',
      );
    }

    const amountUsd = Math.round(priceAmountCents) / 100;
    const auth = Buffer.from(`${this.keyId}:${this.secret}`).toString('base64');
    // Without this, the gateway's checkout page has nowhere to send the
    // customer back to once paid — same resolveSiteUrl() helper the reset/
    // verify-email links use in password-reset.service.ts/
    // email-verification.service.ts. The `checkout=return` marker is read by
    // WalletClient to decide whether this load is specifically a return from
    // the deposit popup it opened (vs. any other reason a tab ends up on
    // /wallet with a window.opener) — see that component's own comment.
    const returnUrl = `${resolveSiteUrl()}/wallet?checkout=return`;

    // Network failure, timeout, and "responded but not with JSON" (e.g. an
    // ngrok/proxy/edge error page in front of the real gateway — caught this
    // exact case live: a stale tunnel returned an HTML 404, and an unguarded
    // res.json() turned that into an unhandled 500 instead of a clean
    // "deposits are down" response) are all real upstream-unavailable cases,
    // not bugs in this app — all three become the same ServiceUnavailable
    // instead of leaking as an unhandled exception.
    let res: Response;
    try {
      res = await fetch(`${this.baseUrl}/graphql`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Basic ${auth}`,
        },
        body: JSON.stringify({
          query: `mutation($input: CreateInvoiceInput!) {
            createInvoice(input: $input) { invoiceNo checkoutUrl status amountUsd currency }
          }`,
          variables: { input: { slug: this.slug, amountUsd, returnUrl } },
        }),
        // Matches SmsManAdapter/TellabotAdapter's 10s timeout — without this, a
        // hung upstream gateway call blocked the whole deposit request
        // indefinitely instead of failing fast (the one integration where a
        // stuck call is most costly: the customer is waiting on a checkout URL).
        signal: AbortSignal.timeout(10_000),
      });
    } catch (err) {
      throw new ServiceUnavailableException(
        `Could not reach the deposit gateway: ${err instanceof Error ? err.message : 'network error'}`,
      );
    }

    let body: CreateInvoiceResponse;
    try {
      body = (await res.json()) as CreateInvoiceResponse;
    } catch {
      throw new ServiceUnavailableException(
        `Deposit gateway returned an unexpected response (HTTP ${res.status}) — it may be temporarily down.`,
      );
    }

    const checkoutUrl = body.data?.createInvoice.checkoutUrl;
    if (!res.ok || body.errors?.length || !body.data || !checkoutUrl) {
      throw new ServiceUnavailableException(
        `Could not start a deposit: ${body.errors?.[0]?.message ?? `gateway returned ${res.status}`}`,
      );
    }

    const invoice = body.data.createInvoice;
    return {
      gatewayPaymentId: invoice.invoiceNo,
      checkoutUrl,
      payAmount: invoice.amountUsd.toFixed(2),
      payCurrency: invoice.currency.toLowerCase(),
    };
  }

  parseWebhook(
    rawBody: string,
    signatureHeader: string | undefined,
  ): PaymentWebhookResult {
    if (!signatureHeader || !this.webhookSecret) {
      throw new UnauthorizedException(
        'Missing webhook signature or secret not configured',
      );
    }

    // Raw hex HMAC-SHA256, no algorithm prefix — confirmed against the real
    // merchant-webhook-dispatch.service.ts, not the (inaccurate) "sha256=..."
    // shape its own integration guide doc describes.
    const expected = crypto
      .createHmac('sha256', this.webhookSecret)
      .update(rawBody)
      .digest('hex');
    const expectedBuf = Buffer.from(expected, 'hex');
    const receivedBuf = Buffer.from(signatureHeader, 'hex');
    if (
      expectedBuf.length !== receivedBuf.length ||
      !crypto.timingSafeEqual(expectedBuf, receivedBuf)
    ) {
      throw new UnauthorizedException('Invalid webhook signature');
    }

    // Signature already checked above, so this is the gateway's own payload —
    // but an empty or truncated delivery must still come back as a clean 400
    // (and not an unhandled JSON.parse throw → 500, which the gateway then
    // retries forever).
    let parsed: {
      invoiceNo?: unknown;
      status?: unknown;
      amountUsd?: unknown;
      currency?: unknown;
      netAmountUsd?: unknown;
    };
    try {
      parsed = JSON.parse(rawBody) as typeof parsed;
    } catch {
      throw new BadRequestException('Webhook body is not valid JSON');
    }
    // createPayment()'s GraphQL response coerces invoiceNo to a string (see
    // CreateInvoiceResponse above), so PendingDeposit.gatewayPaymentId is
    // always stored as a string — but the gateway's outbound webhook sends
    // its raw Prisma int column value, i.e. a JSON *number*. Accept either
    // wire shape and normalise to a string here rather than depending on the
    // sender to always stringify it.
    const invoiceNo =
      typeof parsed?.invoiceNo === 'string'
        ? parsed.invoiceNo
        : typeof parsed?.invoiceNo === 'number'
          ? String(parsed.invoiceNo)
          : undefined;
    if (!invoiceNo) {
      throw new BadRequestException('Webhook body is missing invoiceNo');
    }
    const status = typeof parsed.status === 'string' ? parsed.status : '';

    const mapped = STATUS_MAP[status];
    if (!mapped) {
      // A status the integration doesn't recognise — treat it as "still
      // waiting" (safe default) but say so, or a future "partially_paid" /
      // "overpaid" leaves deposits stuck with no trace of why.
      this.logger.warn(
        `Webhook for invoice ${invoiceNo}: unrecognised gateway status "${status}" — treating as waiting`,
      );
    }

    // Only present when the gateway's own fee is known for this payment (Plisio,
    // currently) — a missing/unparsable value must fall back to "unknown", not "0",
    // so handleDepositWebhook() credits the full reported amount rather than treating
    // a parse failure as "no fee was ever deducted."
    const parsedNetAmountUsd = Number(parsed.netAmountUsd);
    const netAmountCents =
      typeof parsed.netAmountUsd !== 'undefined' &&
      Number.isFinite(parsedNetAmountUsd)
        ? Math.round(parsedNetAmountUsd * 100)
        : undefined;

    return {
      gatewayPaymentId: invoiceNo,
      status: mapped ?? 'waiting',
      priceAmountCents: Math.round(Number(parsed.amountUsd) * 100),
      payCurrency:
        typeof parsed.currency === 'string'
          ? parsed.currency.toLowerCase()
          : undefined,
      netAmountCents,
    };
  }
}
