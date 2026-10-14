export interface CreatePaymentResult {
  gatewayPaymentId: string;
  /** Hosted checkout page to redirect the user to — this gateway is a redirect flow, not an in-page address/QR code. */
  checkoutUrl: string;
  payAmount: string;
  payCurrency: string;
}

export interface PaymentWebhookResult {
  gatewayPaymentId: string;
  status: 'waiting' | 'confirming' | 'finished' | 'failed' | 'expired';
  /** Actual fiat value paid, in cents — only trustworthy once status === 'finished'. */
  priceAmountCents: number;
  /** Real, from the gateway's own payload — undefined for older rows recorded before this was captured. */
  payCurrency?: string;
  /**
   * What the merchant actually nets after the upstream gateway's own commission
   * (Plisio only, for now) — undefined whenever that fee is unknown, so the caller
   * falls back to crediting the full `priceAmountCents` (this gateway's long-standing
   * behavior, unchanged for every other provider and for Plisio payments where the
   * fee wasn't reported).
   */
  netAmountCents?: number;
}

/**
 * Same reasoning as ProviderAdapter (docs/ARCHITECTURE_DECISIONS.md ADR-003):
 * one interface so the crypto gateway can be swapped without touching
 * WalletService. Implementation: MerchantGatewayGateway (our own
 * payment-gateway-api project, routed to CoinGate) — see that file for why
 * this is a redirect-to-hosted-checkout flow rather than an in-page address.
 */
export interface PaymentGateway {
  createPayment(
    orderId: string,
    priceAmountCents: number,
    payCurrency?: string,
  ): Promise<CreatePaymentResult>;
  /** Verifies the webhook signature and parses the payload — throws if the signature is invalid. */
  parseWebhook(
    rawBody: string,
    signatureHeader: string | undefined,
  ): PaymentWebhookResult;
}

export const PAYMENT_GATEWAY = Symbol('PAYMENT_GATEWAY');
