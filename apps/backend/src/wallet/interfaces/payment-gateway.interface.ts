export interface CreatePaymentResult {
  gatewayPaymentId: string;
  payAddress: string;
  payAmount: string;
  payCurrency: string;
}

export interface PaymentWebhookResult {
  gatewayPaymentId: string;
  orderId: string;
  status: 'waiting' | 'confirming' | 'finished' | 'failed' | 'expired';
  /** Actual fiat value paid, in cents — only trustworthy once status === 'finished'. */
  priceAmountCents: number;
  /** e.g. 'usdttrc20' / 'btc' — real, from the gateway's own payload (NOWPayments' documented `pay_currency`), not inferred. Undefined for older rows recorded before this was captured. */
  payCurrency?: string;
}

/**
 * Same reasoning as ProviderAdapter (docs/ARCHITECTURE_DECISIONS.md ADR-003):
 * one interface so the crypto gateway can be swapped without touching
 * WalletService. Only one implementation exists at MVP (NOWPayments).
 */
export interface PaymentGateway {
  createPayment(orderId: string, priceAmountCents: number, payCurrency?: string): Promise<CreatePaymentResult>;
  /** Verifies the webhook signature and parses the payload — throws if the signature is invalid. */
  parseWebhook(rawBody: string, signatureHeader: string | undefined): PaymentWebhookResult;
}

export const PAYMENT_GATEWAY = Symbol('PAYMENT_GATEWAY');
